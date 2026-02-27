import { TaskNodeConfig, DAGExecutionResult } from '../types';
import { sortTopology } from './topology-sorter';
import { DAGContext } from './dag-context';
import { runTask } from './task-runner';
import { Logger } from '../observability/logger';

const defaultLogger = new Logger();

/**
 * DAG 执行引擎（纯函数）
 *
 * 职责单一：编排调度
 *   1. 拓扑排序
 *   2. 逐层遍历，检查依赖，调度 runTask 执行
 *   3. 收集结果
 */
export async function executeDAG(nodes: TaskNodeConfig[], logger?: Logger): Promise<DAGExecutionResult> {
  const log = (logger ?? defaultLogger).child('DAG');
  const startTime = Date.now();

  const levels = sortTopology(nodes);
  const context = new DAGContext();
  context.initialize(nodes);

  log.info('Topology sorted', { layers: levels.length, nodeCount: nodes.length });

  for (let i = 0; i < levels.length; i++) {
    const layer = levels[i];
    log.info(`Layer ${i} started`, { nodes: layer });

    const { executable, skipped } = classifyNodes(layer, context);

    skipped.forEach(id => {
      context.markSkipped(id);
      log.warn(`Node skipped`, { nodeId: id, reason: 'upstream not met' });
    });

    await Promise.allSettled(
      executable.map(id => executeNode(id, context, log))
    );
  }

  const result = context.toResult(startTime);
  log.info('DAG completed', { durationMs: Date.now() - startTime });
  return result;
}

function classifyNodes(layer: string[], context: DAGContext): { executable: string[]; skipped: string[] } {
  const executable: string[] = [];
  const skipped: string[] = [];

  for (const id of layer) {
    if (context.areDependenciesMet(id)) {
      executable.push(id);
    } else {
      skipped.push(id);
    }
  }

  return { executable, skipped };
}

async function executeNode(nodeId: string, context: DAGContext, log: Logger): Promise<void> {
  const state = context.getState(nodeId);
  context.markRunning(nodeId);

  const result = await runTask(state.config, context, log);

  if (result.success) {
    context.markCompleted(nodeId, result.result);
    log.info('Node completed', {
      nodeId,
      durationMs: result.durationMs,
      attempts: result.attempts,
    });
  } else {
    context.markFailed(nodeId, result.error || '未知错误', result.attempts);
    log.error('Node failed', {
      nodeId,
      error: result.error,
      attempts: result.attempts,
      durationMs: result.durationMs,
    });
  }
}
