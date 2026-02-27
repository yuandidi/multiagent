export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  role: Role;
  content: string;
  /** 工具名（role='tool' 时必填） */
  name?: string;
  /** 关联的 tool call ID（role='tool' 时必填） */
  toolCallId?: string;
  /** 模型请求调用的工具列表（role='assistant' 时可能存在） */
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    /** JSON 字符串形式的参数 */
    arguments: string;
  };
  /** Gemini 3+ 要求多轮 function calling 时保留的签名，用于维持推理链 */
  thoughtSignature?: string;
}

export interface ModelRequestOptions {
  model: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  /** 模型可调用的工具声明（格式由 Provider 决定） */
  tools?: unknown[];
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ModelResponse {
  message: Message;
  usage?: TokenUsage;
}

export interface ModelStreamChunk {
  /** 本次 chunk 的文本内容（可能为空字符串） */
  content: string;
  /** 模型请求的工具调用（流式场景下出现在最后一个 chunk） */
  toolCalls?: ToolCall[];
  /** 是否为流的最后一个 chunk */
  isFinished?: boolean;
  usage?: TokenUsage;
}

/** LLM 提供商的抽象接口 */
export interface ModelProvider {
  readonly name: string;
  /** 一次性生成完整响应 */
  generate(options: ModelRequestOptions): Promise<ModelResponse>;
  /** 流式生成，逐 chunk 返回。可选实现，不支持流式的 Provider 可不实现 */
  generateStream?(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown>;
}
