import { GoogleGenAI } from '@google/genai';
import { 
  ModelProvider, 
  ModelRequestOptions, 
  ModelResponse, 
  Message,
  ToolCall,
  TokenUsage,
  ModelStreamChunk
} from '../types';

/**
 * 真实的 Gemini 提供商，接入 Google 官方最新 @google/genai SDK
 * 
 * 完整支持：
 *   - 纯文本对话
 *   - Function Calling（工具调用）
 *   - 流式输出
 *   - 多轮工具调用上下文
 */
export class GeminiProvider implements ModelProvider {
  public readonly name = 'gemini';
  private ai: GoogleGenAI;

  constructor(apiKey?: string) {
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('缺少 GEMINI_API_KEY，请在环境变量或构造函数中提供。');
    }
    this.ai = new GoogleGenAI({ apiKey: key });
  }

  async generate(options: ModelRequestOptions): Promise<ModelResponse> {
    const modelName = options.model || 'gemini-3-flash-preview';
    const systemInstructionMsg = options.messages.find(m => m.role === 'system');
    const systemInstruction = systemInstructionMsg ? systemInstructionMsg.content : undefined;
    const contents = this.convertToGeminiContents(options.messages);

    try {
      const response = await this.ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
          tools: options.tools,
        }
      });

      const usage = this.extractUsage(response.usageMetadata);

      // 优先检查是否有 function call
      if (response.functionCalls && response.functionCalls.length > 0) {
        const toolCalls: ToolCall[] = response.functionCalls.map((fc: any, i: number) => ({
          id: `call_${Date.now()}_${i}`,
          type: 'function' as const,
          function: {
            name: fc.name,
            arguments: JSON.stringify(fc.args || {}),
          },
        }));

        return {
          message: { role: 'assistant', content: '', toolCalls },
          usage,
        };
      }

      return {
        message: { role: 'assistant', content: response.text || '' },
        usage,
      };
    } catch (error: any) {
      console.error('[GeminiProvider] 模型调用失败:', error.message);
      throw error;
    }
  }

  async *generateStream(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown> {
    const modelName = options.model || 'gemini-3-flash-preview';
    const systemInstructionMsg = options.messages.find(m => m.role === 'system');
    const systemInstruction = systemInstructionMsg ? systemInstructionMsg.content : undefined;
    const contents = this.convertToGeminiContents(options.messages);

    try {
      const stream = await this.ai.models.generateContentStream({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
          tools: options.tools,
        }
      });

      for await (const chunk of stream) {
        const usage = this.extractUsage(chunk.usageMetadata);

        // 流式模式下也可能收到 function call
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          const toolCalls: ToolCall[] = chunk.functionCalls.map((fc: any, i: number) => ({
            id: `call_${Date.now()}_${i}`,
            type: 'function' as const,
            function: {
              name: fc.name,
              arguments: JSON.stringify(fc.args || {}),
            },
          }));
          yield { content: '', toolCalls, isFinished: true, usage };
          return;
        }

        yield { content: chunk.text || '', isFinished: false, usage };
      }
    } catch (error: any) {
      console.error('[GeminiProvider] 模型流式调用失败:', error.message);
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
          parts: msg.toolCalls.map(tc => ({
            functionCall: {
              name: tc.function.name,
              args: JSON.parse(tc.function.arguments),
            },
          })),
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
