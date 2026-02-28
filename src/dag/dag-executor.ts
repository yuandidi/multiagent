import { TaskNodeConfig, TaskStatus, DAGExecutionResult } from '../types';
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
export interface DAGExecutorOptions {
  onNodeStatusChange?: (nodeId: string, status: TaskStatus, result?: unknown, error?: string) => void;
}

export async function executeDAG(nodes: TaskNodeConfig[], logger?: Logger, options?: DAGExecutorOptions): Promise<DAGExecutionResult> {
  const log = (logger ?? defaultLogger).child('DAG');
  const startTime = Date.now();

  const levels = sortTopology(nodes);
  const context = new DAGContext();
  context.initialize(nodes);

  if (options?.onNodeStatusChange) {
    for (const node of nodes) {
      options.onNodeStatusChange(node.id, TaskStatus.PENDING);
    }
  }

  log.info('Topology sorted', { layers: levels.length, nodeCount: nodes.length });

  for (let i = 0; i < levels.length; i++) {
    const layer = levels[i];
    log.info(`Layer ${i} started`, { nodes: layer });

    const { executable, skipped } = classifyNodes(layer, context);

    skipped.forEach(id => {
      context.markSkipped(id);
      options?.onNodeStatusChange?.(id, TaskStatus.SKIPPED);
      log.warn(`Node skipped`, { nodeId: id, reason: 'upstream not met' });
    });

    await Promise.allSettled(
      executable.map(id => executeNode(id, context, log, options))
    );
  }

  const result = context.buildExecutionResult(startTime);
  log.info('DAG completed', { durationMs: Date.now() - startTime });
  return result;
}

function classifyNodes(layer: string[], context: DAGContext): { executable: string[]; skipped: string[] } {
  const executable: string[] = [];
  const skipped: string[] = [];

  for (const id of layer) {
    if (context.isSkipped(id)) {
      // 已被条件分支标记为跳过
      continue;
    }
    if (context.areDependenciesMet(id)) {
      executable.push(id);
    } else {
      skipped.push(id);
    }
  }

  return { executable, skipped };
}

async function executeNode(nodeId: string, context: DAGContext, log: Logger, options?: DAGExecutorOptions): Promise<void> {
  const state = context.getState(nodeId);
  context.markRunning(nodeId);
  options?.onNodeStatusChange?.(nodeId, TaskStatus.RUNNING);

  const result = await runTask(state.config, context, log);

  if (result.success) {
    context.markCompleted(nodeId, result.result);
    options?.onNodeStatusChange?.(nodeId, TaskStatus.COMPLETED, result.result);

    const skipTargets = extractSkipTargets(result.result);
    if (skipTargets.length > 0) {
      for (const targetId of skipTargets) {
        context.markSkipped(targetId);
        options?.onNodeStatusChange?.(targetId, TaskStatus.SKIPPED);
        log.info('Node skip (condition branch)', { nodeId: targetId, decidedBy: nodeId });
      }
    }

    log.info('Node completed', {
      nodeId,
      durationMs: result.durationMs,
      attempts: result.attempts,
    });
  } else {
    context.markFailed(nodeId, result.error || '未知错误', result.attempts);
    options?.onNodeStatusChange?.(nodeId, TaskStatus.FAILED, undefined, result.error);
    log.error('Node failed', {
      nodeId,
      error: result.error,
      attempts: result.attempts,
      durationMs: result.durationMs,
    });
  }
}

/** 从节点结果中提取 skipTargets（通用 DAG 级能力，不依赖 Workflow 类型） */
function extractSkipTargets(result: unknown): string[] {
  if (result == null || typeof result !== 'object') return [];
  const targets = (result as Record<string, unknown>).skipTargets;
  return Array.isArray(targets) ? targets : [];
}
