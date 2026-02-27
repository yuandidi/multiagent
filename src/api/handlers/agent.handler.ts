import { RouteContext, json } from '../router';
import { ModelProvider, MemoryStore } from '../../types';
import { AgentExecutor } from '../../execution/agent-executor';
import { DefaultToolRegistry } from '../../tool/registry';
import { createToolExecutor } from '../../tool/executor';
import { EventBus, RuntimeEvents } from '../../event-bus';

interface AgentHandlerDeps {
  model: ModelProvider;
  memory: MemoryStore;
  toolRegistry: DefaultToolRegistry;
  toolExecutor: ReturnType<typeof createToolExecutor>;
  eventBus: EventBus;
}

export function createAgentHandlers(deps: AgentHandlerDeps) {
  const { model, memory, toolRegistry, toolExecutor, eventBus } = deps;

  return {
    /** POST /api/agent/run — 普通模式 */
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

    /**
     * POST /api/agent/stream — 流式模式
     *
     * 使用 SSE 把 Agent 的每一步实时推送到前端：
     *   event: chunk   → 模型输出的一个文本片段
     *   event: step    → 工具调用/推理完成等结构化事件
     *   event: done    → 最终结果
     */
    async stream({ req, body, res }: RouteContext): Promise<void> {
      const { sessionId, message, systemPrompt, maxSteps } = body || {};

      if (!sessionId || !message) {
        json(res, { error: '缺少必填字段: sessionId, message' }, 400);
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const send = (event: string, data: any) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // 为本次请求注册一组临时监听器，结束后自动清理
      type Handler<K extends keyof RuntimeEvents> = (payload: RuntimeEvents[K]) => void;

      const onChunk: Handler<'agent:model_chunk'> = ({ chunk, stepIndex }) => {
        send('chunk', { chunk, stepIndex });
      };
      const onToolCall: Handler<'agent:tool_call'> = (payload) => {
        send('step', { type: 'tool_call', ...payload });
      };
      const onToolResult: Handler<'agent:tool_result'> = (payload) => {
        send('step', { type: 'tool_result', ...payload });
      };
      const onThinking: Handler<'agent:thinking'> = (payload) => {
        send('step', { type: 'thinking', ...payload });
      };

      eventBus.on('agent:model_chunk', onChunk);
      eventBus.on('agent:tool_call', onToolCall);
      eventBus.on('agent:tool_result', onToolResult);
      eventBus.on('agent:thinking', onThinking);

      try {
        const agent = new AgentExecutor(model, memory, toolRegistry, toolExecutor, {
          maxSteps: maxSteps || 10,
          systemPrompt: systemPrompt || '你是一个智能助手。遇到数学计算请使用 calculator 工具。',
          stream: true,
        }, eventBus);

        const result = await agent.run(sessionId, message);

        send('done', {
          sessionId: result.sessionId,
          answer: result.finalAnswer,
          state: result.finalState,
          steps: result.totalSteps,
          tokens: result.totalTokens,
          durationMs: result.totalDurationMs,
          stepsDetail: result.steps,
        });
      } catch (error: any) {
        send('error', { error: error.message });
      } finally {
        eventBus.off('agent:model_chunk', onChunk);
        eventBus.off('agent:tool_call', onToolCall);
        eventBus.off('agent:tool_result', onToolResult);
        eventBus.off('agent:thinking', onThinking);
        res.end();
      }
    },

    /** GET /api/sessions/:id/messages — 获取会话历史 */
    async getMessages({ params, res }: RouteContext): Promise<void> {
      const messages = await memory.getMessages(params.id);
      json(res, { sessionId: params.id, messages, count: messages.length });
    },
  };
}
