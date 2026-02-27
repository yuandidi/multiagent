import * as http from 'http';

import { RouteContext, json } from '../router';
import { SSEEvent } from '../../types';
import { appService, conversationService } from '../../platform';
import { createAppRuntime } from '../../platform/app-runtime';
import { EventBus, RuntimeEvents } from '../../event-bus';

function sendSSE(res: http.ServerResponse, { event, data }: SSEEvent): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * 平台对话 Handler
 *
 * 完整闭环：
 *   1. 从数据库加载 App 配置
 *   2. 自动创建或复用 Conversation
 *   3. 用 App 配置动态组装 AgentExecutor
 *   4. 流式执行推理，SSE 实时推送
 *   5. 消息自动持久化到数据库
 */
export function createPlatformChatHandlers(eventBus: EventBus) {
  return {
    /**
     * POST /api/apps/:appId/chat
     *
     * body: {
     *   message: string;
     *   conversationId?: string;  // 为空则自动创建新对话
     *   userId?: string;
     *   stream?: boolean;         // 默认 true
     * }
     *
     * Response: SSE stream
     *   event: chunk         → 模型输出片段
     *   event: step          → 工具调用等结构化事件
     *   event: conversation  → 对话元数据（新建时推送）
     *   event: done          → 最终结果
     *   event: error         → 错误
     */
    async chat({ params, body, res }: RouteContext): Promise<void> {
      const { appId } = params;
      const { message, conversationId, userId } = body || {};

      if (!message) {
        return json(res, { error: 'message is required' }, 400);
      }

      // 1. 加载 App 配置
      const app = await appService.findById(appId);
      if (!app) {
        return json(res, { error: 'App not found' }, 404);
      }

      // 2. 创建或复用 Conversation
      let convId = conversationId;
      let isNewConversation = false;

      if (!convId) {
        const conv = await conversationService.create(appId, userId, message.slice(0, 50));
        convId = conv.id;
        isNewConversation = true;
      } else {
        const existing = await conversationService.findById(convId);
        if (!existing || existing.appId !== appId) {
          return json(res, { error: 'Conversation not found or does not belong to this app' }, 404);
        }
      }

      // 3. SSE 头
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      if (isNewConversation) {
        sendSSE(res, { event: 'conversation', data: { conversationId: convId, isNew: true } });
      }

      const { executor } = createAppRuntime({
        modelProvider: app.modelProvider,
        modelName: app.modelName,
        temperature: app.temperature,
        maxTokens: app.maxTokens,
        systemPrompt: app.systemPrompt,
        enabledTools: app.enabledTools,
      }, eventBus);

      type Handler<K extends keyof RuntimeEvents> = (payload: RuntimeEvents[K]) => void;

      const onChunk: Handler<'agent:model_chunk'> = ({ chunk, stepIndex }) => {
        sendSSE(res, { event: 'chunk', data: { chunk, stepIndex } });
      };
      const onToolCall: Handler<'agent:tool_call'> = (payload) => {
        sendSSE(res, { event: 'step', data: { type: 'tool_call', ...payload } });
      };
      const onToolResult: Handler<'agent:tool_result'> = (payload) => {
        sendSSE(res, { event: 'step', data: { type: 'tool_result', ...payload } });
      };
      const onThinking: Handler<'agent:thinking'> = (payload) => {
        sendSSE(res, { event: 'step', data: { type: 'thinking', ...payload } });
      };

      eventBus.on('agent:model_chunk', onChunk);
      eventBus.on('agent:tool_call', onToolCall);
      eventBus.on('agent:tool_result', onToolResult);
      eventBus.on('agent:thinking', onThinking);

      try {
        const result = await executor.run(convId, message);

        sendSSE(res, {
          event: 'done',
          data: {
            conversationId: convId,
            answer: result.finalAnswer,
            state: result.finalState,
            steps: result.totalSteps,
            tokens: result.totalTokens,
            durationMs: result.totalDurationMs,
          },
        });
      } catch (error: any) {
        sendSSE(res, { event: 'error', data: { error: error.message } });
      } finally {
        eventBus.off('agent:model_chunk', onChunk);
        eventBus.off('agent:tool_call', onToolCall);
        eventBus.off('agent:tool_result', onToolResult);
        eventBus.off('agent:thinking', onThinking);
        res.end();
      }
    },
  };
}
