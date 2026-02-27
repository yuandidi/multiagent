import { 
  ModelProvider, 
  AgentState, 
  AgentExecutorConfig, 
  ExecutionStep, 
  ExecutionResult,
  ModelResponse,
  ToolCall,
  TokenUsage,
  MemoryStore,
} from '../types';
import { StateMachine } from './state-machine';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { EventBus } from '../event-bus';

/**
 * Agent 执行引擎 — 整个 Runtime 的心脏
 *
 * 支持两种推理模式：
 *   - 普通模式：model.generate()，一次性返回完整结果
 *   - 流式模式：model.generateStream()，逐 chunk 发射 agent:model_chunk 事件
 *
 * 外部通过 config.stream 控制使用哪种模式。
 */
export class AgentExecutor {
  private stateMachine = new StateMachine();
  private steps: ExecutionStep[] = [];
  private totalTokens = 0;
  private lastModelResponse: ModelResponse | null = null;

  constructor(
    private model: ModelProvider,
    private memory: MemoryStore,
    private toolRegistry: DefaultToolRegistry,
    private toolExecutor: ReturnType<typeof createToolExecutor>,
    private config: AgentExecutorConfig & { stream?: boolean },
    private eventBus?: EventBus,
  ) {}

  async run(sessionId: string, userInput: string): Promise<ExecutionResult> {
    const startTime = Date.now();
    this.steps = [];
    this.totalTokens = 0;
    this.lastModelResponse = null;
    this.stateMachine.reset();

    this.eventBus?.emit('agent:start', { sessionId, userInput });

    const existingSession = await this.memory.getSession(sessionId);
    if (!existingSession) {
      await this.memory.addMessage(sessionId, {
        role: 'system',
        content: this.config.systemPrompt,
      });
    }

    await this.memory.addMessage(sessionId, {
      role: 'user',
      content: userInput,
    });

    this.stateMachine.transition(AgentState.THINKING, '收到用户输入，开始推理');

    for (let stepIndex = 0; stepIndex < this.config.maxSteps; stepIndex++) {
      if (this.stateMachine.isTerminal()) break;

      const stepStart = Date.now();

      switch (this.stateMachine.getState()) {
        case AgentState.THINKING:
          if (this.config.stream && this.model.generateStream) {
            await this.handleThinkingStream(sessionId, stepIndex, stepStart);
          } else {
            await this.handleThinking(sessionId, stepIndex, stepStart);
          }
          break;
        case AgentState.TOOL_CALL:
          await this.handleToolCall(sessionId, stepIndex, stepStart);
          break;
        case AgentState.WAITING:
          break;
      }

      this.route();
    }

    if (!this.stateMachine.isTerminal()) {
      this.stateMachine.transition(AgentState.ERROR, `超过最大步数限制 (${this.config.maxSteps})`);
      this.eventBus?.emit('agent:error', { sessionId, error: `超过最大步数限制 (${this.config.maxSteps})` });
    }

    const result = this.buildResult(sessionId, startTime);

    this.eventBus?.emit('agent:finished', {
      sessionId,
      answer: result.finalAnswer,
      totalSteps: result.totalSteps,
      totalTokens: result.totalTokens,
      durationMs: result.totalDurationMs,
    });

    return result;
  }

  // ========== 普通推理（一次性返回） ==========

  private async handleThinking(sessionId: string, stepIndex: number, stepStart: number): Promise<void> {
    this.eventBus?.emit('agent:thinking', { sessionId, stepIndex });

    const messages = await this.memory.getMessages(sessionId);

    const modelResponse = await this.model.generate({
      model: this.config.modelName || process.env.DASHSCOPE_MODEL || 'qwen-plus',
      messages,
      tools: this.toolRegistry.toGeminiTools(),
    });

    if (modelResponse.usage) {
      this.totalTokens += modelResponse.usage.totalTokens;
    }

    await this.memory.addMessage(sessionId, modelResponse.message);
    this.lastModelResponse = modelResponse;

    this.steps.push({
      stepIndex,
      state: AgentState.THINKING,
      modelResponse: modelResponse.message.content,
      tokenUsage: modelResponse.usage ? { ...modelResponse.usage } : undefined,
      durationMs: Date.now() - stepStart,
      timestamp: Date.now(),
    });

    this.eventBus?.emit('agent:model_reply', {
      sessionId,
      stepIndex,
      content: modelResponse.message.content,
      tokens: modelResponse.usage?.totalTokens,
    });
  }

  // ========== 流式推理（逐 chunk 发射事件） ==========

  private async handleThinkingStream(sessionId: string, stepIndex: number, stepStart: number): Promise<void> {
    this.eventBus?.emit('agent:thinking', { sessionId, stepIndex });

    const messages = await this.memory.getMessages(sessionId);
    const stream = this.model.generateStream!({
      model: this.config.modelName || process.env.DASHSCOPE_MODEL || 'qwen-plus',
      messages,
      tools: this.toolRegistry.toGeminiTools(),
    });

    let fullContent = '';
    let toolCalls: ToolCall[] | undefined;
    let lastUsage: TokenUsage | undefined;

    for await (const chunk of stream) {
      if (chunk.content) {
        fullContent += chunk.content;
        this.eventBus?.emit('agent:model_chunk', {
          sessionId,
          stepIndex,
          chunk: chunk.content,
        });
      }
      if (chunk.toolCalls) toolCalls = chunk.toolCalls;
      if (chunk.usage) lastUsage = chunk.usage;
    }

    if (lastUsage) {
      this.totalTokens += lastUsage.totalTokens;
    }

    const assembledMessage = { role: 'assistant' as const, content: fullContent, toolCalls };
    await this.memory.addMessage(sessionId, assembledMessage);
    this.lastModelResponse = { message: assembledMessage, usage: lastUsage };

    this.steps.push({
      stepIndex,
      state: AgentState.THINKING,
      modelResponse: fullContent,
      tokenUsage: lastUsage ? { ...lastUsage } : undefined,
      durationMs: Date.now() - stepStart,
      timestamp: Date.now(),
    });

    this.eventBus?.emit('agent:model_reply', {
      sessionId,
      stepIndex,
      content: fullContent,
      tokens: lastUsage?.totalTokens,
    });
  }

  // ========== 工具执行 ==========

  private async handleToolCall(sessionId: string, stepIndex: number, _stepStart: number): Promise<void> {
    const toolCalls = this.lastModelResponse?.message.toolCalls || [];

    for (const toolCall of toolCalls) {
      const toolStart = Date.now();

      this.eventBus?.emit('agent:tool_call', {
        sessionId,
        stepIndex,
        toolName: toolCall.function.name,
        args: toolCall.function.arguments,
      });

      const toolResult = await this.toolExecutor.execute(
        toolCall.function.name,
        toolCall.function.arguments,
        { sessionId }
      );

      await this.memory.addMessage(sessionId, {
        role: 'tool',
        content: JSON.stringify(toolResult.success ? toolResult.result : { error: toolResult.error }),
        name: toolCall.function.name,
        toolCallId: toolCall.id,
      });

      const durationMs = Date.now() - toolStart;

      this.steps.push({
        stepIndex,
        state: AgentState.TOOL_CALL,
        toolCall: {
          name: toolCall.function.name,
          arguments: toolCall.function.arguments,
          result: toolResult.result,
          error: toolResult.error,
        },
        durationMs,
        timestamp: Date.now(),
      });

      this.eventBus?.emit('agent:tool_result', {
        sessionId,
        stepIndex,
        toolName: toolCall.function.name,
        success: toolResult.success,
        result: toolResult.result,
        error: toolResult.error,
        durationMs,
      });
    }
  }

  // ========== 路由决策 ==========

  private route(): void {
    const current = this.stateMachine.getState();
    switch (current) {
      case AgentState.THINKING: {
        const toolCalls = this.lastModelResponse?.message.toolCalls;
        if (toolCalls && toolCalls.length > 0) {
          this.stateMachine.transition(AgentState.TOOL_CALL, `模型请求调用工具: ${toolCalls.map(tc => tc.function.name).join(', ')}`);
        } else {
          this.stateMachine.transition(AgentState.FINISHED, '模型输出最终回答');
        }
        break;
      }
      case AgentState.TOOL_CALL: {
        this.lastModelResponse = null;
        this.stateMachine.transition(AgentState.THINKING, '工具执行完毕，回到推理');
        break;
      }
      case AgentState.WAITING: {
        this.stateMachine.transition(AgentState.THINKING, '收到外部输入，继续推理');
        break;
      }
    }
  }

  // ========== 结果组装 ==========

  private buildResult(sessionId: string, startTime: number): ExecutionResult {
    const lastAnswer = this.steps
      .filter(s => s.state === AgentState.THINKING && s.modelResponse)
      .pop()?.modelResponse || '[Agent 未能生成最终回答]';

    return {
      sessionId,
      finalAnswer: lastAnswer,
      steps: this.steps,
      totalSteps: this.steps.length,
      totalTokens: this.totalTokens,
      totalDurationMs: Date.now() - startTime,
      finalState: this.stateMachine.getState(),
    };
  }
}
