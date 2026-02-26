import { RouteContext, json } from '../router';
import { AgentExecutor } from '../../execution/agent-executor';
import { Container } from '../container';

/**
 * 创建 Agent 相关的路由处理器
 * 通过闭包注入依赖，处理器本身只关心请求/响应
 */
export function createAgentHandlers(container: Container) {
  const { model, memory, toolRegistry, toolExecutor, eventBus } = container;

  return {
    /** POST /api/agent/run — 执行 Agent */
    async run({ body, res }: RouteContext): Promise<void> {
      const { sessionId, message, systemPrompt, maxSteps } = body || {};

      if (!sessionId || !message) {
        json(res, { error: '缺少必填字段: sessionId, message' }, 400);
        return;
      }

      const agent = new AgentExecutor(model, memory, toolRegistry, toolExecutor, {
        maxSteps: maxSteps || 10,
        systemPrompt: systemPrompt || '你是一个智能助手。遇到数学计算请使用 calculator 工具。',
      }, eventBus);

      const result = await agent.run(sessionId, message);

      json(res, {
        sessionId: result.sessionId,
        answer: result.finalAnswer,
        state: result.finalState,
        steps: result.totalSteps,
        tokens: result.totalTokens,
        durationMs: result.totalDurationMs,
        stepsDetail: result.steps,
      });
    },

    /** GET /api/sessions/:id/messages — 获取会话历史 */
    async getMessages({ params, res }: RouteContext): Promise<void> {
      const messages = await memory.getMessages(params.id);
      json(res, { sessionId: params.id, messages, count: messages.length });
    },
  };
}
