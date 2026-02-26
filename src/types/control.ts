/**
 * API Key 记录
 */
export interface APIKeyRecord {
  key: string;
  userId: string;
  /** 该 Key 拥有的权限标签 */
  permissions: Permission[];
  /** 每分钟最大请求数 */
  rateLimit: number;
  /** 总预算上限（美元），-1 表示不限 */
  budgetLimitUsd: number;
  createdAt: number;
  enabled: boolean;
}

/**
 * 权限类型
 */
export enum Permission {
  /** 可以调用大模型 */
  MODEL_ACCESS     = 'MODEL_ACCESS',
  /** 可以使用工具 */
  TOOL_ACCESS      = 'TOOL_ACCESS',
  /** 可以执行 DAG 工作流 */
  DAG_ACCESS       = 'DAG_ACCESS',
  /** 管理员权限 */
  ADMIN            = 'ADMIN',
}

/**
 * 配额快照
 */
export interface QuotaSnapshot {
  userId: string;
  /** 当前窗口内已使用的请求数 */
  requestsUsed: number;
  /** 当前窗口的请求上限 */
  requestsLimit: number;
  /** 已消耗的预算（美元） */
  budgetUsed: number;
  /** 预算上限 */
  budgetLimit: number;
  /** 当前窗口重置时间 */
  windowResetsAt: number;
}

/**
 * 控制平面校验结果
 */
export interface GateResult {
  allowed: boolean;
  reason?: string;
}
