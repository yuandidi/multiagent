import { TaskNodeConfig, DAGExecutionResult } from '../types';
import { sortTopology } from './topology-sorter';
import { DAGContext } from './dag-context';
import { runTask } from './task-runner';

/**
 * DAG 执行引擎（纯函数）
 *
 * 职责单一：编排调度
 *   1. 拓扑排序
 *   2. 逐层遍历，检查依赖，调度 runTask 执行
 *   3. 收集结果
 */
export async function executeDAG(nodes: TaskNodeConfig[]): Promise<DAGExecutionResult> {
  const startTime = Date.now();

  // 1. 拓扑排序
  const levels = sortTopology(nodes);

  // 2. 初始化运行时上下文
  const context = new DAGContext();
  context.initialize(nodes);

  console.log(`[DAG] 拓扑排序完成，共 ${levels.length} 层:`);
  levels.forEach((level, i) => console.log(`  Layer ${i}: [${level.join(', ')}]`));
  console.log();

  // 3. 逐层执行
  for (let i = 0; i < levels.length; i++) {
    const layer = levels[i];
    console.log(`[DAG] ▶ 开始执行 Layer ${i}: [${layer.join(', ')}]`);

    const { executable, skipped } = classifyNodes(layer, context);

    skipped.forEach(id => {
      context.markSkipped(id);
      console.log(`  [${id}] SKIPPED — 上游节点未全部完成`);
    });

    await Promise.allSettled(
      executable.map(id => executeNode(id, context))
    );

    console.log();
  }

  return context.toResult(startTime);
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

async function executeNode(nodeId: string, context: DAGContext): Promise<void> {
  const state = context.getState(nodeId);
  context.markRunning(nodeId);

  const result = await runTask(state.config, context);

  if (result.success) {
    context.markCompleted(nodeId, result.result);
    const retryInfo = result.attempts > 1 ? ` [第 ${result.attempts} 次尝试]` : '';
    console.log(`  [${nodeId}] COMPLETED (${result.durationMs}ms)${retryInfo}`);
  } else {
    context.markFailed(nodeId, result.error || '未知错误', result.attempts);
    console.log(`  [${nodeId}] FAILED: ${result.error}`);
  }
}
