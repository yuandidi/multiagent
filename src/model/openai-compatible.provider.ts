/**
 * OpenAI 兼容 Provider
 *
 * 支持所有 OpenAI 兼容 API（阿里百炼 DashScope、DeepSeek、Moonshot 等）。
 * 通过 baseUrl + apiKey 配置即可接入不同平台。
 */

import {
  ModelProvider,
  ModelRequestOptions,
  ModelResponse,
  ModelStreamChunk,
  Message,
  ToolCall,
  TokenUsage,
} from '../types';
import { Logger } from '../observability/logger';

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel?: string;
  providerName?: string;
  logger?: Logger;
}

export class OpenAICompatibleProvider implements ModelProvider {
  public readonly name: string;
  private apiKey: string;
  private baseUrl: string;
  private defaultModel: string;
  private log: Logger;

  constructor(config: OpenAICompatibleConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.defaultModel = config.defaultModel || 'qwen-plus';
    this.name = config.providerName || 'openai-compatible';
    this.log = config.logger?.child(this.name) ?? new Logger().child(this.name);
  }

  async generate(options: ModelRequestOptions): Promise<ModelResponse> {
    const model = options.model || this.defaultModel;
    const start = Date.now();

    this.log.info('generate called', {
      model,
      messageCount: options.messages.length,
      hasTools: !!options.tools?.length,
    });

    const body: Record<string, unknown> = {
      model,
      messages: this.convertMessages(options.messages),
      temperature: options.temperature,
      max_tokens: options.maxTokens,
      stop: options.stop,
      stream: false,
    };

    if (options.tools && options.tools.length > 0) {
      body.tools = options.tools;
    }

    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`API error ${res.status}: ${errText}`);
      }

      const data = await res.json() as OpenAIChatResponse;
      const choice = data.choices?.[0];
      const msg = choice?.message;

      const usage: TokenUsage | undefined = data.usage ? {
        promptTokens: data.usage.prompt_tokens || 0,
        completionTokens: data.usage.completion_tokens || 0,
        totalTokens: data.usage.total_tokens || 0,
      } : undefined;

      const durationMs = Date.now() - start;

      if (msg?.tool_calls && msg.tool_calls.length > 0) {
        const toolCalls: ToolCall[] = msg.tool_calls.map(tc => ({
          id: tc.id,
          type: 'function' as const,
          function: {
            name: tc.function.name,
            arguments: tc.function.arguments,
          },
        }));

        this.log.info('generate returned tool calls', {
          durationMs,
          toolNames: toolCalls.map(tc => tc.function.name),
          tokens: usage?.totalTokens,
        });

        return {
          message: { role: 'assistant', content: msg.content || '', toolCalls },
          usage,
        };
      }

      this.log.info('generate returned text', {
        durationMs,
        contentLength: (msg?.content || '').length,
        tokens: usage?.totalTokens,
      });

      return {
        message: { role: 'assistant', content: msg?.content || '' },
        usage,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.log.error('generate failed', { model, durationMs: Date.now() - start, error: errMsg });
      throw err;
    }
  }

  async *generateStream(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown> {
    const model = options.model || this.defaultModel;
    const start = Date.now();

    this.log.info('generateStream called', {
      model,
      messageCount: options.messages.length,
      hasTools: !!options.tools?.length,
    });

    const body: Record<string, unknown> = {
      model,
      messages: this.convertMessages(options.messages),
      temperature: options.temperature,
      max_tokens: options.maxTokens,
      stop: options.stop,
      stream: true,
    };

    if (options.tools && options.tools.length > 0) {
      body.tools = options.tools;
    }

    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`API error ${res.status}: ${errText}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const payload = trimmed.slice(6);
          if (payload === '[DONE]') return;

          try {
            const chunk = JSON.parse(payload) as OpenAIStreamChunk;
            const delta = chunk.choices?.[0]?.delta;

            if (delta?.tool_calls) {
              const toolCalls: ToolCall[] = delta.tool_calls.map(tc => ({
                id: tc.id || `call_${Date.now()}`,
                type: 'function' as const,
                function: {
                  name: tc.function?.name || '',
                  arguments: tc.function?.arguments || '',
                },
              }));
              yield { content: '', toolCalls, isFinished: true };
              return;
            }

            const usage: TokenUsage | undefined = chunk.usage ? {
              promptTokens: chunk.usage.prompt_tokens || 0,
              completionTokens: chunk.usage.completion_tokens || 0,
              totalTokens: chunk.usage.total_tokens || 0,
            } : undefined;

            yield {
              content: delta?.content || '',
              isFinished: chunk.choices?.[0]?.finish_reason === 'stop',
              usage,
            };
          } catch {
            // skip malformed chunks
          }
        }
      }

      this.log.debug('stream completed', { durationMs: Date.now() - start });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.log.error('generateStream failed', { model, durationMs: Date.now() - start, error: errMsg });
      throw err;
    }
  }

  private convertMessages(messages: Message[]): OpenAIMessage[] {
    return messages.map(msg => {
      if (msg.role === 'tool') {
        return {
          role: 'tool' as const,
          content: msg.content,
          tool_call_id: msg.toolCallId || '',
        };
      }

      if (msg.role === 'assistant' && msg.toolCalls?.length) {
        return {
          role: 'assistant' as const,
          content: msg.content || '',
          tool_calls: msg.toolCalls.map(tc => ({
            id: tc.id,
            type: 'function' as const,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
        };
      }

      return { role: msg.role, content: msg.content };
    });
  }
}

// ─── OpenAI API Types ───

interface OpenAIMessage {
  role: string;
  content: string;
  tool_call_id?: string;
  tool_calls?: {
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }[];
}

interface OpenAIChatResponse {
  choices: {
    message: {
      role: string;
      content: string | null;
      tool_calls?: {
        id: string;
        type: 'function';
        function: { name: string; arguments: string };
      }[];
    };
    finish_reason: string;
  }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

interface OpenAIStreamChunk {
  choices: {
    delta: {
      content?: string;
      tool_calls?: {
        id?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
    finish_reason?: string;
  }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}
