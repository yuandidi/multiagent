import { 
  ModelProvider, 
  ModelRequestOptions, 
  ModelResponse, 
  Message,
  ToolCall,
  ModelStreamChunk
} from '../types';

/**
 * 模拟的大模型提供商，用于本地快速测试和开发 Agent Runtime 核心逻辑。
 * 不消耗真实 Token。
 */
export class MockProvider implements ModelProvider {
  public readonly name = 'mock';

  /**
   * 可以通过这个属性配置 Mock 模型预设的回答
   */
  public presetResponses: string[] = [];
  
  /**
   * 可以通过这个属性配置 Mock 模型预设的工具调用
   */
  public presetToolCalls: ToolCall[][] = [];

  private responseIndex = 0;
  private toolCallIndex = 0;

  async generate(options: ModelRequestOptions): Promise<ModelResponse> {
    // 模拟网络延迟 (500ms)
    await new Promise(resolve => setTimeout(resolve, 500));

    // 计算消耗 (简单的估算逻辑)
    const promptTokens = options.messages.reduce((acc, msg) => acc + msg.content.length, 0);
    
    // 决定下一条回复是普通的文本消息，还是需要调用工具
    const responseMessage: Message = {
      role: 'assistant',
      content: ''
    };

    // 如果预设了工具调用，我们就优先返回工具调用
    if (this.presetToolCalls.length > 0 && this.toolCallIndex < this.presetToolCalls.length) {
      responseMessage.toolCalls = this.presetToolCalls[this.toolCallIndex];
      this.toolCallIndex++;
    } else {
      // 否则返回预设的文本回答，如果没有预设，则返回一个默认占位符
      responseMessage.content = this.presetResponses[this.responseIndex] || `[Mock] 这是一条来自 MockProvider 的模拟回复，这是针对你的消息 "${options.messages[options.messages.length - 1].content}" 的响应。`;
      this.responseIndex++;
    }

    const completionTokens = responseMessage.content.length + (responseMessage.toolCalls ? 50 : 0);

    return {
      message: responseMessage,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens
      }
    };
  }

  async *generateStream(options: ModelRequestOptions): AsyncGenerator<ModelStreamChunk, void, unknown> {
    const response = await this.generate(options);
    
    // 模拟流式输出
    const content = response.message.content;
    const chunkSize = 5; // 每次输出 5 个字符
    
    for (let i = 0; i < content.length; i += chunkSize) {
      await new Promise(resolve => setTimeout(resolve, 50)); // 模拟延迟
      yield {
        content: content.slice(i, i + chunkSize),
        isFinished: false
      };
    }

    yield {
      content: '',
      toolCalls: response.message.toolCalls,
      isFinished: true,
      usage: response.usage
    };
  }
}
