import {
  WorkflowGraph,
  WorkflowExecutionInput,
  WorkflowExecutionResult,
  WorkflowNodeResult,
  TaskStatus,
  ModelProvider,
  NodeHandlerContext,
} from '../types';
import { compileWorkflow } from './compiler';
import { executeDAG, type DAGExecutorOptions } from '../dag/dag-executor';
import { Logger } from '../observability/logger';
import { setTemplateLogger } from './template';

interface WorkflowServiceDeps {
  model: ModelProvider;
  logger: Logger;
}

/**
 * WorkflowService — 编排工作流的编译与执行
 *
 * 职责单一：接收 graph + input → 编译 → 执行 DAG → 收集结果
 * 不负责构造 ModelProvider（通过依赖注入获取）
 */
export function createWorkflowService(deps: WorkflowServiceDeps) {
  const log = deps.logger.child('Workflow');
  setTemplateLogger(log);

  return {
    async executeWorkflow(
      graph: WorkflowGraph,
      input: WorkflowExecutionInput,
      dagOptions?: DAGExecutorOptions,
    ): Promise<WorkflowExecutionResult> {
      const start = Date.now();

      log.info('Workflow execution started', {
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        inputLength: input.input.length,
      });

      const handlerContext: NodeHandlerContext = {
        callLLM: createLLMCaller(deps.model),
        model: deps.model,
        logger: log,
        onNodeStatusChange: dagOptions?.onNodeStatusChange,
      };

      let taskNodes;
      try {
        taskNodes = compileWorkflow(graph, handlerContext, input.input, deps.logger);
      } catch (err) {
        log.error('Workflow compilation failed', {
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }

      let dagResult;
      try {
        dagResult = await executeDAG(taskNodes, deps.logger, dagOptions);
      } catch (err) {
        log.error('Workflow DAG execution failed', {
          error: err instanceof Error ? err.message : String(err),
          durationMs: Date.now() - start,
        });
        throw err;
      }

      const nodeResults = collectNodeResults(graph, dagResult);
      const endNode = graph.nodes.find(n => n.type === 'end');
      const endResult = endNode ? dagResult.nodes[endNode.id]?.result : undefined;

      const result: WorkflowExecutionResult = {
        success: dagResult.success,
        output: endResult,
        nodeResults,
        totalDurationMs: Date.now() - start,
      };

      log.info('Workflow execution completed', {
        success: result.success,
        totalDurationMs: result.totalDurationMs,
        completedNodes: nodeResults.filter(n => n.status === 'completed').length,
        failedNodes: nodeResults.filter(n => n.status === 'failed').length,
        skippedNodes: nodeResults.filter(n => n.status === 'skipped').length,
      });

      return result;
    },
  };
}

/** 从 DAG 结果收集每个节点的执行信息（纯转换，无副作用） */
function collectNodeResults(
  graph: WorkflowGraph,
  dagResult: { nodes: Record<string, { result?: unknown; durationMs?: number; status: TaskStatus; error?: string }> },
): WorkflowNodeResult[] {
  return graph.nodes.map(node => {
    const state = dagResult.nodes[node.id];
    if (!state) return { nodeId: node.id, nodeType: node.type, label: node.label, output: undefined, durationMs: 0, status: 'skipped' as const };

    return {
      nodeId: node.id,
      nodeType: node.type,
      label: node.label,
      output: state.result,
      durationMs: state.durationMs ?? 0,
      status: state.status === TaskStatus.COMPLETED
        ? 'completed' as const
        : state.status === TaskStatus.SKIPPED
          ? 'skipped' as const
          : 'failed' as const,
      error: state.error,
    };
  });
}

/** 创建 LLM 调用器（将 ModelProvider 适配为 NodeHandlerContext.callLLM 签名） */
function createLLMCaller(model: ModelProvider) {
  return async (options: {
    model?: string;
    systemPrompt: string;
    userMessage: string;
    temperature?: number;
    maxTokens?: number;
  }) => {
    const result = await model.generate({
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.userMessage },
      ],
      model: options.model || process.env.DASHSCOPE_MODEL || 'qwen-plus',
      temperature: options.temperature,
      maxTokens: options.maxTokens,
    });
    return result.message.content;
  };
}

export type WorkflowService = ReturnType<typeof createWorkflowService>;
