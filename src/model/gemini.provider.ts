import { GoogleGenAI } from '@google/genai';
import { 
  ModelProvider, 
  ModelRequestOptions, 
  ModelResponse, 
  Message,
  ModelStreamChunk
} from '../types';

/**
 * 真实的 Gemini 提供商，接入 Google 官方最新 @google/genai SDK
 */
export class GeminiProvider implements ModelProvider {
  public readonly name = 'gemini';
  private ai: GoogleGenAI;

  constructor(apiKey?: string) {
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('缺少 GEMINI_API_KEY，请在环境变量或构造函数中提供。');
    }
    // 使用最新版的 SDK 进行初始化
    this.ai = new GoogleGenAI({ apiKey: key });
  }

  /**
   * 将我们统一的 Message 转换为 Gemini 最新 SDK 需要的 contents 数组格式
   */
  private convertToGeminiFormat(messages: Message[]): any[] {
    const contents: any[] = [];
    
    for (const msg of messages) {
      if (msg.role === 'system') {
        // System Prompt 在新版 SDK 中放入了 config 中
        continue; 
      }
      
      const role = msg.role === 'assistant' ? 'model' : 'user';
      contents.push({ role, parts: [{ text: msg.content }] });
    }
    
    return contents;
  }

  async generate(options: ModelRequestOptions): Promise<ModelResponse> {
    // 默认使用 gemini-3-flash-preview
    const modelName = options.model || 'gemini-3-flash-preview';
    
    // 提取系统提示词
    const systemInstructionMsg = options.messages.find(m => m.role === 'system');
    const systemInstruction = systemInstructionMsg ? systemInstructionMsg.content : undefined;

    // 转换历史消息格式
    const contents = this.convertToGeminiFormat(options.messages);

    try {
      // 使用最新的 API 结构
      const response = await this.ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction: systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
        }
      });
      
      // 新版 SDK 直接从 response.text 获取回复
      const text = response.text;

      // 获取 Token 的使用统计
      const usageMetadata = response.usageMetadata;
      const usage = usageMetadata ? {
        promptTokens: usageMetadata.promptTokenCount || 0,
        completionTokens: usageMetadata.candidatesTokenCount || 0,
        totalTokens: usageMetadata.totalTokenCount || 0
      } : undefined;

      return {
        message: {
          role: 'assistant',
          content: text || ''
        },
        usage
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
    const contents = this.convertToGeminiFormat(options.messages);

    try {
      const responseStream = await this.ai.models.generateContentStream({
        model: modelName,
        contents,
        config: {
          systemInstruction: systemInstruction,
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens,
          stopSequences: options.stop,
        }
      });

      for await (const chunk of responseStream) {
        // 获取 Token 的使用统计 (通常只在最后一个 chunk 中存在)
        const usageMetadata = chunk.usageMetadata;
        const usage = usageMetadata ? {
          promptTokens: usageMetadata.promptTokenCount || 0,
          completionTokens: usageMetadata.candidatesTokenCount || 0,
          totalTokens: usageMetadata.totalTokenCount || 0
        } : undefined;

        yield {
          content: chunk.text || '',
          isFinished: false, // 简化处理，由调用方判断迭代结束
          usage
        };
      }
    } catch (error: any) {
      console.error('[GeminiProvider] 模型流式调用失败:', error.message);
      throw error;
    }
  }
}
