import { TaskNodeConfig, TaskNodeState, TaskStatus } from '../types';

/**
 * DAG 运行时上下文
 * 封装所有节点状态的管理，是 DAG 执行过程中的"单一事实来源"
 */
export class DAGContext {
  private nodeStates = new Map<string, TaskNodeState>();

  /**
   * 用节点配置列表初始化运行时上下文
   */
  initialize(nodes: TaskNodeConfig[]): void {
    this.nodeStates.clear();
    for (const node of nodes) {
      this.nodeStates.set(node.id, {
        config: node,
        status: TaskStatus.PENDING,
        retries: 0,
      });
    }
  }

  getState(nodeId: string): TaskNodeState {
    const state = this.nodeStates.get(nodeId);
    if (!state) throw new Error(`节点不存在: ${nodeId}`);
    return state;
  }

  getAllStates(): Map<string, TaskNodeState> {
    return this.nodeStates;
  }

  /**
   * 检查某个节点的所有上游依赖是否已经完成
   */
  areDependenciesMet(nodeId: string): boolean {
    const state = this.getState(nodeId);
    return state.config.dependencies.every(
      depId => this.getState(depId).status === TaskStatus.COMPLETED
    );
  }

  /**
   * 收集上游节点的输出，作为当前节点的输入
   */
  collectInputs(nodeId: string): Record<string, any> {
    const state = this.getState(nodeId);
    const inputs: Record<string, any> = {};
    for (const depId of state.config.dependencies) {
      inputs[depId] = this.getState(depId).result;
    }
    return inputs;
  }

  /**
   * 标记节点为运行中
   */
  markRunning(nodeId: string): void {
    const state = this.getState(nodeId);
    state.status = TaskStatus.RUNNING;
    state.startedAt = Date.now();
  }

  /**
   * 标记节点为完成
   */
  markCompleted(nodeId: string, result: any): void {
    const state = this.getState(nodeId);
    state.status = TaskStatus.COMPLETED;
    state.result = result;
    state.completedAt = Date.now();
    state.durationMs = state.completedAt - (state.startedAt || state.completedAt);
  }

  /**
   * 标记节点为失败
   */
  markFailed(nodeId: string, error: string, retries: number): void {
    const state = this.getState(nodeId);
    state.status = TaskStatus.FAILED;
    state.error = error;
    state.retries = retries;
    state.completedAt = Date.now();
    state.durationMs = state.completedAt - (state.startedAt || state.completedAt);
  }

  /**
   * 标记节点为跳过
   */
  markSkipped(nodeId: string): void {
    this.getState(nodeId).status = TaskStatus.SKIPPED;
  }

  isSkipped(nodeId: string): boolean {
    return this.getState(nodeId).status === TaskStatus.SKIPPED;
  }

  /**
   * 构建最终结果
   */
  buildExecutionResult(startTime: number): { nodes: Record<string, TaskNodeState>; success: boolean; totalDurationMs: number } {
    const nodes: Record<string, TaskNodeState> = {};
    let success = true;
    for (const [id, state] of this.nodeStates) {
      nodes[id] = state;
      if (state.status !== TaskStatus.COMPLETED && state.status !== TaskStatus.SKIPPED) {
        success = false;
      }
    }
    return { nodes, success, totalDurationMs: Date.now() - startTime };
  }
}
