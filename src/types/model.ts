export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  role: Role;
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ModelRequestOptions {
  model: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  tools?: any[];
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
  content: string;
  toolCalls?: ToolCall[];
  isFinished?: boolean;
  usage?: TokenUsage;
}

export interface ModelProvider {
  readonly name: string;
  generate(options: ModelRequestOptions): Promise<ModelResponse>;
  generateStream?(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown>;
}
