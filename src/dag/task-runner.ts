import { TaskNodeConfig } from '../types';
import { DAGContext } from './dag-context';
import { createRetryController, withTimeout } from './retry-controller';
import { Logger } from '../observability/logger';

export interface TaskRunResult {
  success: boolean;
  result?: any;
  error?: string;
  attempts: number;
  durationMs: number;
}

/**
 * 执行单个 DAG 节点（纯函数）
 * 职责：执行节点函数，处理超时和重试
 * 不关心依赖关系（那是 DAGExecutor 的事）
 */
export async function runTask(node: TaskNodeConfig, context: DAGContext, logger?: Logger): Promise<TaskRunResult> {
  const log = logger?.child('TaskRunner');
  const startTime = Date.now();
  const timeoutMs = node.timeoutMs || 60_000;
  const retryController = createRetryController(node.retryCount || 0);

  const inputs = context.collectInputs(node.id);

  try {
    const { result, attempts } = await retryController.execute(
      () => withTimeout(
        node.execute(inputs),
        timeoutMs,
        `节点 "${node.id}" 执行超时 (${timeoutMs}ms)`
      ),
      (attempt, error) => {
        log?.warn(`Retry attempt`, {
          nodeId: node.id,
          attempt,
          error: error.message,
        });
      }
    );

    return { success: true, result, attempts, durationMs: Date.now() - startTime };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      error: msg,
      attempts: (node.retryCount || 0) + 1,
      durationMs: Date.now() - startTime,
    };
  }
}
