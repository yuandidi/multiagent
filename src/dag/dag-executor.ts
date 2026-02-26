import { TaskNodeConfig, DAGExecutionResult } from '../types';
import { TopologySorter } from './topology-sorter';
import { DAGContext } from './dag-context';
import { TaskRunner } from './task-runner';

/**
 * DAG 执行引擎
 *
 * 职责单一：编排调度
 *   1. 调用 TopologySorter 拓扑排序
 *   2. 逐层遍历，检查依赖，调度 TaskRunner 执行
 *   3. 收集结果
 *
 * 不关心：重试策略（RetryController）、超时控制（withTimeout）、
 *         状态管理细节（DAGContext）、单节点执行（TaskRunner）
 */
export class DAGExecutor {
  private sorter = new TopologySorter();
  private runner = new TaskRunner();

  async execute(nodes: TaskNodeConfig[]): Promise<DAGExecutionResult> {
    const startTime = Date.now();

    // 1. 拓扑排序
    const levels = this.sorter.sort(nodes);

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

      // 筛选出可执行的节点 vs 需要跳过的节点
      const { executable, skipped } = this.classifyNodes(layer, context);

      skipped.forEach(id => {
        context.markSkipped(id);
        console.log(`  [${id}] SKIPPED — 上游节点未全部完成`);
      });

      // 同一层内并行执行
      await Promise.allSettled(
        executable.map(id => this.runNode(id, context))
      );

      console.log();
    }

    // 4. 返回结果
    return context.toResult(startTime);
  }

  /**
   * 将一层中的节点分为可执行和需跳过两组
   */
  private classifyNodes(layer: string[], context: DAGContext): { executable: string[]; skipped: string[] } {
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

  /**
   * 执行单个节点，并根据结果更新上下文
   */
  private async runNode(nodeId: string, context: DAGContext): Promise<void> {
    const state = context.getState(nodeId);
    context.markRunning(nodeId);

    const result = await this.runner.run(state.config, context);

    if (result.success) {
      context.markCompleted(nodeId, result.result);
      const retryInfo = result.attempts > 1 ? ` [第 ${result.attempts} 次尝试]` : '';
      console.log(`  [${nodeId}] COMPLETED (${result.durationMs}ms)${retryInfo}`);
    } else {
      context.markFailed(nodeId, result.error || '未知错误', result.attempts);
      console.log(`  [${nodeId}] FAILED: ${result.error}`);
    }
  }
}
