/**
 * DAG 任务节点的执行状态
 */
export enum TaskStatus {
  PENDING    = 'PENDING',     // 等待依赖完成
  READY      = 'READY',       // 依赖已满足，可以执行
  RUNNING    = 'RUNNING',     // 正在执行中
  COMPLETED  = 'COMPLETED',   // 执行成功
  FAILED     = 'FAILED',      // 执行失败
  SKIPPED    = 'SKIPPED',     // 因上游失败而跳过
}

/**
 * DAG 中的单个任务节点定义
 */
export interface TaskNodeConfig {
  /** 节点唯一 ID */
  id: string;
  /** 节点显示名称 */
  name: string;
  /** 该节点依赖的上游节点 ID 列表（这些节点必须全部完成才能开始本节点） */
  dependencies: string[];
  /** 重试次数（默认 0 不重试） */
  retryCount?: number;
  /** 超时时间 ms（默认 60s） */
  timeoutMs?: number;
  /** 节点的执行函数：接收上游节点的输出作为输入，返回本节点的输出 */
  execute: (inputs: Record<string, any>) => Promise<any>;
}

/**
 * 节点运行时状态（在执行过程中不断更新）
 */
export interface TaskNodeState {
  config: TaskNodeConfig;
  status: TaskStatus;
  result?: any;
  error?: string;
  /** 已经重试了几次 */
  retries: number;
  startedAt?: number;
  completedAt?: number;
  durationMs?: number;
}

/**
 * DAG 整体执行结果
 */
export interface DAGExecutionResult {
  /** 所有节点的最终状态 */
  nodes: Record<string, TaskNodeState>;
  /** 是否全部成功 */
  success: boolean;
  totalDurationMs: number;
}
