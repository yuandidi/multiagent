import { ModelProvider } from '../types';
import { GeminiProvider } from './gemini.provider';
import { OpenAICompatibleProvider } from './openai-compatible.provider';
import { Logger } from '../observability/logger';

/**
 * 根据环境变量 MODEL_PROVIDER 创建对应的 ModelProvider 实例
 *
 * 支持的 provider:
 *   - gemini (默认) — Google Gemini
 *   - dashscope — 阿里百炼 DashScope (OpenAI 兼容)
 *   - custom — 任意 OpenAI 兼容端点
 */
export function createModelProvider(logger: Logger): ModelProvider {
  const provider = process.env.MODEL_PROVIDER || 'gemini';

  switch (provider) {
    case 'dashscope': {
      const apiKey = process.env.DASHSCOPE_API_KEY;
      if (!apiKey) throw new Error('缺少 DASHSCOPE_API_KEY');
      return new OpenAICompatibleProvider({
        apiKey,
        baseUrl: process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        defaultModel: process.env.DASHSCOPE_MODEL || 'qwen-plus',
        providerName: 'dashscope',
        logger,
      });
    }
    case 'custom': {
      const apiKey = process.env.CUSTOM_API_KEY;
      if (!apiKey) throw new Error('缺少 CUSTOM_API_KEY');
      const baseUrl = process.env.CUSTOM_BASE_URL;
      if (!baseUrl) throw new Error('缺少 CUSTOM_BASE_URL');
      return new OpenAICompatibleProvider({
        apiKey,
        baseUrl,
        defaultModel: process.env.CUSTOM_MODEL || 'gpt-4o',
        providerName: process.env.CUSTOM_PROVIDER_NAME || 'custom',
        logger,
      });
    }
    case 'gemini':
    default:
      return new GeminiProvider(undefined, logger);
  }
}
