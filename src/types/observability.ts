/**
 * 日志级别
 */
export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO  = 'INFO',
  WARN  = 'WARN',
  ERROR = 'ERROR',
}

/**
 * 结构化日志条目
 */
export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: number;
  /** 产生日志的模块标签，如 "GeminiProvider"、"AgentExecutor" */
  tag?: string;
  /** 关联的会话 ID */
  sessionId?: string;
  /** 请求级追踪 ID，串联同一次请求的所有日志 */
  traceId?: string;
  /** 附加的结构化数据 */
  data?: Record<string, any>;
}

/**
 * Trace 中的单个 Span（一次操作的追踪记录）
 */
export interface Span {
  spanId: string;
  /** 父级 Span ID（用于构建调用树） */
  parentSpanId?: string;
  /** 操作名称，如 "model.generate", "tool.execute.calculator" */
  operationName: string;
  startTime: number;
  endTime?: number;
  durationMs?: number;
  status: 'running' | 'success' | 'error';
  /** 附加标签 */
  tags: Record<string, string | number | boolean>;
}

/**
 * 一次完整 Agent 执行的 Trace
 */
export interface Trace {
  traceId: string;
  sessionId: string;
  spans: Span[];
  startTime: number;
  endTime?: number;
}

/**
 * Token 用量快照
 */
export interface TokenSnapshot {
  sessionId: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** 估算成本（美元） */
  estimatedCostUsd: number;
  timestamp: number;
}

/**
 * 聚合指标
 */
export interface AggregatedMetrics {
  totalSessions: number;
  totalTokens: number;
  totalCostUsd: number;
  avgTokensPerSession: number;
  avgStepsPerSession: number;
  toolCallCount: Record<string, number>;
  errorRate: number;
}
