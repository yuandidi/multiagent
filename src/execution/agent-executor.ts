import { 
  ModelProvider, 
  Message,
  AgentState, 
  AgentExecutorConfig, 
  ExecutionStep, 
  ExecutionResult,
  ModelResponse,
} from '../types';
import { StateMachine } from './state-machine';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { InMemoryStore } from '../memory/in-memory.store';

/**
 * Agent 执行引擎 — 整个 Runtime 的心脏
 *
 * 驱动 ReAct 循环：
 *   INIT → THINKING → (TOOL_CALL → THINKING)* → FINISHED
 *
 * 设计原则：
 *   - 每个状态处理器只做自己的事（单一职责）
 *   - 状态转移的决策统一由 route() 路由方法负责
 */
export class AgentExecutor {
  private stateMachine = new StateMachine();
  private steps: ExecutionStep[] = [];
  private totalTokens = 0;

  /** 当前轮次模型的原始响应，供路由器和后续状态消费 */
  private lastModelResponse: ModelResponse | null = null;

  constructor(
    private model: ModelProvider,
    private memory: InMemoryStore,
    private toolRegistry: DefaultToolRegistry,
    private toolExecutor: ReturnType<typeof createToolExecutor>,
    private config: AgentExecutorConfig,
  ) {}

  async run(sessionId: string, userInput: string): Promise<ExecutionResult> {
    const startTime = Date.now();
    this.steps = [];
    this.totalTokens = 0;
    this.lastModelResponse = null;
    this.stateMachine.reset();

    // 初始化会话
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

    // ========== ReAct 主循环：状态处理 → 路由决策 ==========
    this.stateMachine.transition(AgentState.THINKING, '收到用户输入，开始推理');

    for (let stepIndex = 0; stepIndex < this.config.maxSteps; stepIndex++) {
      if (this.stateMachine.isTerminal()) break;

      const stepStart = Date.now();

      // Phase 1: 执行当前状态的处理逻辑
      switch (this.stateMachine.getState()) {
        case AgentState.THINKING:
          await this.handleThinking(sessionId, stepIndex, stepStart);
          break;
        case AgentState.TOOL_CALL:
          await this.handleToolCall(sessionId, stepIndex, stepStart);
          break;
        case AgentState.WAITING:
          await this.handleWaiting(stepIndex);
          break;
      }

      // Phase 2: 路由决策 — 根据当前上下文决定下一个状态
      this.route();
    }

    if (!this.stateMachine.isTerminal()) {
      this.stateMachine.transition(AgentState.ERROR, `超过最大步数限制 (${this.config.maxSteps})`);
    }

    return this.buildResult(sessionId, startTime);
  }

  // ========== 状态处理器（每个只做自己的事） ==========

  /** THINKING: 只负责调用大模型并记录结果 */
  private async handleThinking(sessionId: string, stepIndex: number, stepStart: number): Promise<void> {
    const messages = await this.memory.getMessages(sessionId);

    const modelResponse = await this.model.generate({
      model: 'gemini-3-flash-preview',
      messages,
      tools: this.toolRegistry.toModelToolSchemas(),
    });

    if (modelResponse.usage) {
      this.totalTokens += modelResponse.usage.totalTokens;
    }

    // 将模型回答写入记忆
    await this.memory.addMessage(sessionId, modelResponse.message);

    // 暂存模型响应，供路由器读取
    this.lastModelResponse = modelResponse;

    this.steps.push({
      stepIndex,
      state: AgentState.THINKING,
      modelResponse: modelResponse.message.content,
      tokenUsage: modelResponse.usage ? { ...modelResponse.usage } : undefined,
      durationMs: Date.now() - stepStart,
      timestamp: Date.now(),
    });

    console.log(`  [Step ${stepIndex}] THINKING — 模型推理完成`);
  }

  /** TOOL_CALL: 只负责执行 pending 的工具调用 */
  private async handleToolCall(sessionId: string, stepIndex: number, stepStart: number): Promise<void> {
    const toolCalls = this.lastModelResponse?.message.toolCalls || [];

    for (const toolCall of toolCalls) {
      const toolStart = Date.now();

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

      this.steps.push({
        stepIndex,
        state: AgentState.TOOL_CALL,
        toolCall: {
          name: toolCall.function.name,
          arguments: toolCall.function.arguments,
          result: toolResult.result,
          error: toolResult.error,
        },
        durationMs: Date.now() - toolStart,
        timestamp: Date.now(),
      });

      console.log(`  [Step ${stepIndex}] TOOL_CALL — 执行 "${toolCall.function.name}" → ${toolResult.success ? '成功' : '失败: ' + toolResult.error}`);
    }
  }

  /** WAITING: 预留的 Human-in-the-Loop 入口 */
  private async handleWaiting(stepIndex: number): Promise<void> {
    console.log(`  [Step ${stepIndex}] WAITING — 等待外部输入（暂未实现）`);
  }

  // ========== 路由器（统一决策下一个状态） ==========

  /**
   * 根据当前状态和上下文，决定下一步应该转移到哪个状态。
   * 这是整个状态机的"大脑"。
   */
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
        // 工具执行完毕后，始终回到 THINKING 让模型消化结果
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
