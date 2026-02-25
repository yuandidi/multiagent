export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  role: Role;
  content: string;
  name?: string; // 对于 tool role 可能是工具的名称
  toolCallId?: string; // 用于匹配 tool call
  toolCalls?: ToolCall[]; // assistant 角色可能会发起工具调用
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string; // 通常是 JSON 字符串
  };
}

export interface ModelRequestOptions {
  model: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  tools?: any[]; // 未来接工具层时的 schema 定义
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

/**
 * 所有大模型供应商必须实现的接口
 */
export interface ModelProvider {
  /**
   * 供应商名称，如 'openai', 'anthropic', 'mock'
   */
  readonly name: string;
  
  /**
   * 阻塞式生成回答
   */
  generate(options: ModelRequestOptions): Promise<ModelResponse>;
  
  /**
   * 异步流式生成回答
   * (我们在未来的实现中会支持返回一个 AsyncGenerator)
   */
  generateStream?(options: ModelRequestOptions): AsyncGenerator<string, void, unknown>;
}
