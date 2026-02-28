import {
  TaskNodeConfig,
  WorkflowGraph,
  WorkflowNode,
  WorkflowEdge,
  NodeHandlerContext,
  ConditionResult,
} from '../types';
import { getNodeHandler } from './node-registry';
import { Logger } from '../observability/logger';

/**
 * WorkflowCompiler — 将可视化工作流 JSON 编译为可执行的 DAG 节点
 *
 * 编译步骤：
 *   1. 解析边关系，构建依赖图
 *   2. 处理条件分支的特殊路由逻辑
 *   3. 为每个节点生成 TaskNodeConfig（注入对应类型的 execute 函数）
 */
export function compileWorkflow(
  graph: WorkflowGraph,
  handlerContext: NodeHandlerContext,
  userInput: string,
  logger?: Logger,
): TaskNodeConfig[] {
  const log = logger?.child('Compiler') ?? new Logger().child('Compiler');

  const incomingEdges = buildIncomingEdges(graph.edges);
  const outgoingEdges = buildOutgoingEdges(graph.edges);

  log.info('Compiling workflow', {
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
  });

  const taskNodes: TaskNodeConfig[] = graph.nodes.map(node => {
    const deps = (incomingEdges.get(node.id) || []).map(e => e.source);

    return {
      id: node.id,
      name: node.label,
      dependencies: deps,
      retryCount: getNodeRetryCount(node),
      timeoutMs: getNodeTimeout(node),
      execute: createExecuteFn(node, outgoingEdges, handlerContext, userInput),
    };
  });

  log.info('Workflow compiled', {
    taskCount: taskNodes.length,
    nodeTypes: graph.nodes.map(n => n.type),
  });

  return taskNodes;
}

/**
 * 为单个节点创建 execute 函数
 *
 * 特殊处理：
 *   - start 节点：注入 __workflow_input
 *   - condition 节点：根据匹配结果，动态决定哪些下游执行
 */
function createExecuteFn(
  node: WorkflowNode,
  outgoingEdges: Map<string, WorkflowEdge[]>,
  ctx: NodeHandlerContext,
  userInput: string,
): (inputs: Record<string, any>) => Promise<any> {
  const handler = getNodeHandler(node.type);

  return async (rawInputs: Record<string, any>) => {
    const inputs = { ...rawInputs };

    if (node.type === 'start') {
      inputs.__workflow_input = userInput;
    }

    const result = await handler(node, inputs, ctx);

    if (node.type === 'condition' && isConditionResult(result)) {
      const edges = outgoingEdges.get(node.id) || [];
      result.skipTargets = edges
        .filter(e => e.sourceHandle !== result.matchedHandle)
        .map(e => e.target);
    }

    return result;
  };
}

function buildIncomingEdges(edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
  const map = new Map<string, WorkflowEdge[]>();
  for (const edge of edges) {
    const list = map.get(edge.target) || [];
    list.push(edge);
    map.set(edge.target, list);
  }
  return map;
}

function buildOutgoingEdges(edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
  const map = new Map<string, WorkflowEdge[]>();
  for (const edge of edges) {
    const list = map.get(edge.source) || [];
    list.push(edge);
    map.set(edge.source, list);
  }
  return map;
}

function isConditionResult(value: unknown): value is ConditionResult {
  return value != null && typeof value === 'object' && (value as ConditionResult).kind === 'condition';
}

const DEFAULT_TIMEOUT = parseInt(process.env.WORKFLOW_NODE_TIMEOUT_MS || '120000', 10);
const AGENT_TIMEOUT = parseInt(process.env.WORKFLOW_AGENT_TIMEOUT_MS || '300000', 10);
const DEFAULT_RETRY = parseInt(process.env.WORKFLOW_NODE_RETRY_COUNT || '1', 10);
const AGENT_RETRY = parseInt(process.env.WORKFLOW_AGENT_RETRY_COUNT || String(DEFAULT_RETRY), 10);

function getNodeTimeout(node: WorkflowNode): number {
  if (node.type === 'agent') return AGENT_TIMEOUT;
  if (node.type === 'start' || node.type === 'end') return 30_000;
  return DEFAULT_TIMEOUT;
}

function getNodeRetryCount(node: WorkflowNode): number {
  if (node.type === 'start' || node.type === 'end') return 0;

  const config = node.config as Record<string, unknown>;
  const raw = config.retryCount;

  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) {
    return raw;
  }

  if (typeof raw === 'string') {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return node.type === 'agent' ? AGENT_RETRY : DEFAULT_RETRY;
}
