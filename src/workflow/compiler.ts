import { TaskNodeConfig } from '../types';
import { WorkflowGraph, WorkflowNode, WorkflowEdge } from '../types';
import { getNodeHandler } from './node-registry';
import { NodeHandlerContext } from './node-handlers';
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

  const nodeMap = new Map(graph.nodes.map(n => [n.id, n]));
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
      execute: createExecuteFn(node, outgoingEdges, nodeMap, handlerContext, userInput),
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
  nodeMap: Map<string, WorkflowNode>,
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

    // 条件节点：标记不匹配的下游分支，让 DAGContext 跳过它们
    if (node.type === 'condition' && result && typeof result === 'object') {
      const condResult = result as Record<string, unknown>;
      if (condResult.__conditionResult) {
        const matchedHandle = condResult.matchedHandle;
        const edges = outgoingEdges.get(node.id) || [];

        condResult.__skipTargets = edges
          .filter(e => e.sourceHandle !== matchedHandle)
          .map(e => e.target);
      }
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
