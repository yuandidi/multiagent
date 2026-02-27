/**
 * Agent 状态机的所有合法状态
 */
export enum AgentState {
  INIT       = 'INIT',        // 初始化，准备接收任务
  THINKING   = 'THINKING',    // 正在调用大模型进行推理
  TOOL_CALL  = 'TOOL_CALL',   // 大模型决定调用工具，等待执行
  WAITING    = 'WAITING',     // 等待外部输入（如 Human-in-the-Loop）
  FINISHED   = 'FINISHED',    // 任务完成，输出最终结果
  ERROR      = 'ERROR',       // 执行过程中出错
}

/**
 * 状态转移记录，用于追踪 Agent 运行轨迹
 */
export interface StateTransition {
  from: AgentState;
  to: AgentState;
  reason: string;
  timestamp: number;
}

/**
 * Agent 单步执行的记录
 */
export interface ExecutionStep {
  stepIndex: number;
  state: AgentState;
  /** 该步大模型的原始响应（如果有） */
  modelResponse?: string;
  /** 该步工具调用信息（如果有） */
  toolCall?: {
    name: string;
    arguments: string;
    result?: any;
    error?: string;
  };
  /** 该步耗费的 Token */
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  durationMs: number;
  timestamp: number;
}

/**
 * 整个 Agent 执行的最终结果
 */
export interface ExecutionResult {
  sessionId: string;
  finalAnswer: string;
  steps: ExecutionStep[];
  totalSteps: number;
  totalTokens: number;
  totalDurationMs: number;
  finalState: AgentState;
}

/**
 * AgentExecutor 的配置
 */
export interface AgentExecutorConfig {
  /** 最大推理步数，防止无限循环 */
  maxSteps: number;
  /** 系统提示词 */
  systemPrompt: string;
  /** LLM 模型名称，不填则使用默认模型 */
  modelName?: string;
}
