import { GoogleGenAI } from '@google/genai';
import type { ToolListUnion } from '@google/genai';
import { 
  ModelProvider, 
  ModelRequestOptions, 
  ModelResponse, 
  Message,
  ToolCall,
  TokenUsage,
  ModelStreamChunk
} from '../types';
import { Logger } from '../observability/logger';

export class GeminiProvider implements ModelProvider {
  public readonly name = 'gemini';
  private ai: GoogleGenAI;
  private log: Logger;

  constructor(apiKey?: string, logger?: Logger) {
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('缺少 GEMINI_API_KEY，请在环境变量或构造函数中提供。');
    }
    this.ai = new GoogleGenAI({ apiKey: key });
    this.log = logger?.child('Gemini') ?? new Logger().child('Gemini');
  }

  async generate(options: ModelRequestOptions): Promise<ModelResponse> {
    const modelName = options.model || 'gemini-3-flash-preview';
    const systemInstructionMsg = options.messages.find(m => m.role === 'system');
    const systemInstruction = systemInstructionMsg ? systemInstructionMsg.content : undefined;
    const contents = this.convertToGeminiContents(options.messages);
    const start = Date.now();

    this.log.info('generate called', {
      model: modelName,
      messageCount: options.messages.length,
      hasTools: !!options.tools?.length,
    });

    try {
      const response = await this.ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
          tools: options.tools as ToolListUnion | undefined,
        }
      });

      const usage = this.extractUsage(response.usageMetadata);
      const durationMs = Date.now() - start;

      if (response.functionCalls && response.functionCalls.length > 0) {
        const rawParts: any[] = response.candidates?.[0]?.content?.parts ?? [];
        const toolCalls: ToolCall[] = response.functionCalls.map((fc: any, i: number) => {
          const matchingPart = rawParts.find(
            (p: any) => p.functionCall?.name === fc.name
          );
          return {
            id: `call_${Date.now()}_${i}`,
            type: 'function' as const,
            function: {
              name: fc.name,
              arguments: JSON.stringify(fc.args || {}),
            },
            thoughtSignature: matchingPart?.thoughtSignature,
          };
        });

        this.log.info('generate returned tool calls', {
          durationMs,
          toolNames: toolCalls.map(tc => tc.function.name),
          tokens: usage?.totalTokens,
        });

        return {
          message: { role: 'assistant', content: '', toolCalls },
          usage,
        };
      }

      this.log.info('generate returned text', {
        durationMs,
        contentLength: (response.text || '').length,
        tokens: usage?.totalTokens,
      });

      return {
        message: { role: 'assistant', content: response.text || '' },
        usage,
      };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.log.error('generate failed', {
        model: modelName,
        durationMs: Date.now() - start,
        error: msg,
      });
      throw error;
    }
  }

  async *generateStream(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown> {
    const modelName = options.model || 'gemini-3-flash-preview';
    const systemInstructionMsg = options.messages.find(m => m.role === 'system');
    const systemInstruction = systemInstructionMsg ? systemInstructionMsg.content : undefined;
    const contents = this.convertToGeminiContents(options.messages);
    const start = Date.now();

    this.log.info('generateStream called', {
      model: modelName,
      messageCount: options.messages.length,
      hasTools: !!options.tools?.length,
    });

    try {
      const stream = await this.ai.models.generateContentStream({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
          tools: options.tools as ToolListUnion | undefined,
        }
      });

      let chunkCount = 0;
      for await (const chunk of stream) {
        chunkCount++;
        const usage = this.extractUsage(chunk.usageMetadata);

        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          const rawParts: any[] = chunk.candidates?.[0]?.content?.parts ?? [];
          const toolCalls: ToolCall[] = chunk.functionCalls.map((fc: any, i: number) => {
            const matchingPart = rawParts.find(
              (p: any) => p.functionCall?.name === fc.name
            );
            return {
              id: `call_${Date.now()}_${i}`,
              type: 'function' as const,
              function: {
                name: fc.name,
                arguments: JSON.stringify(fc.args || {}),
              },
              thoughtSignature: matchingPart?.thoughtSignature,
            };
          });

          this.log.info('stream returned tool calls', {
            durationMs: Date.now() - start,
            chunkCount,
            toolNames: toolCalls.map(tc => tc.function.name),
            tokens: usage?.totalTokens,
          });

          yield { content: '', toolCalls, isFinished: true, usage };
          return;
        }

        yield { content: chunk.text || '', isFinished: false, usage };
      }

      this.log.debug('stream completed', {
        durationMs: Date.now() - start,
        chunkCount,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.log.error('generateStream failed', {
        model: modelName,
        durationMs: Date.now() - start,
        error: msg,
      });
      throw error;
    }
  }

  /**
   * 将统一的 Message[] 转换为 Gemini SDK 的 contents 格式
   * 
   * 关键处理：
   *   - system → 跳过（放 config.systemInstruction）
   *   - assistant + toolCalls → model 角色 + functionCall parts
   *   - tool → user 角色 + functionResponse parts
   *   - user/assistant → 普通 text parts
   */
  private convertToGeminiContents(messages: Message[]): any[] {
    const contents: any[] = [];

    for (const msg of messages) {
      if (msg.role === 'system') continue;

      if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
        contents.push({
          role: 'model',
          parts: msg.toolCalls.map(tc => {
            const part: any = {
              functionCall: {
                name: tc.function.name,
                args: JSON.parse(tc.function.arguments),
              },
            };
            if (tc.thoughtSignature) {
              part.thoughtSignature = tc.thoughtSignature;
            }
            return part;
          }),
        });
        continue;
      }

      if (msg.role === 'tool') {
        let responseData: any;
        try { responseData = JSON.parse(msg.content); } catch { responseData = { result: msg.content }; }

        contents.push({
          role: 'user',
          parts: [{
            functionResponse: {
              name: msg.name || 'unknown',
              response: responseData,
            },
          }],
        });
        continue;
      }

      const role = msg.role === 'assistant' ? 'model' : 'user';
      contents.push({ role, parts: [{ text: msg.content }] });
    }

    return contents;
  }

  private extractUsage(usageMetadata: any): TokenUsage | undefined {
    if (!usageMetadata) return undefined;
    return {
      promptTokens: usageMetadata.promptTokenCount || 0,
      completionTokens: usageMetadata.candidatesTokenCount || 0,
      totalTokens: usageMetadata.totalTokenCount || 0,
    };
  }
}
