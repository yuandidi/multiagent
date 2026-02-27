import * as http from 'http';

import { RouteContext, json } from '../router';
import { SSEEvent } from '../../types';
import { appService, conversationService } from '../../platform';
import { createAppRuntime } from '../../platform/app-runtime';
import { EventBus, RuntimeEvents } from '../../event-bus';
import { Logger } from '../../observability/logger';
import { KnowledgeService } from '../../knowledge';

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
export function createPlatformChatHandlers(eventBus: EventBus, logger?: Logger, knowledgeService?: KnowledgeService) {
  const log = logger?.child('PlatformChat') ?? new Logger().child('PlatformChat');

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

      const app = await appService.findById(appId);
      if (!app) {
        log.warn('App not found', { appId });
        return json(res, { error: 'App not found' }, 404);
      }

      log.info('Chat request received', { appId, appName: app.name, hasConversationId: !!conversationId });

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

      // RAG: 如果 App 绑定了知识库，检索相关上下文
      const datasetIds: string[] = JSON.parse(app.datasetIds || '[]');
      let ragContext = '';

      if (knowledgeService && datasetIds.length > 0) {
        try {
          const retrievalResults = await knowledgeService.retrieve(message, {
            datasetIds,
            topK: 3,
            minScore: 0.3,
          });

          if (retrievalResults.length > 0) {
            ragContext = retrievalResults
              .map((r, i) => `[${i + 1}] (来源: ${r.documentName})\n${r.content}`)
              .join('\n\n');

            log.info('RAG context injected', {
              appId,
              datasetCount: datasetIds.length,
              resultCount: retrievalResults.length,
              topScore: retrievalResults[0]?.score,
              contextPreview: ragContext.slice(0, 200),
            });
          }
        } catch (err) {
          log.warn('RAG retrieval failed, proceeding without context', {
            appId,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // 构建增强的 system prompt
      const ragSystemPrompt = ragContext
        ? `${app.systemPrompt}\n\n【重要规则】以下是从知识库中检索到的参考资料，你必须严格基于这些内容来回答用户问题。禁止使用你自己的训练知识来编造或补充信息。如果参考资料无法回答问题，请说"根据现有资料无法回答"。\n\n${ragContext}`
        : app.systemPrompt;

      // 将 RAG context 也注入到用户消息中（双重保障，提高模型遵循度）
      const enhancedMessage = ragContext
        ? `请严格根据以下参考资料回答我的问题。\n\n参考资料：\n${ragContext}\n\n我的问题：${message}`
        : message;

      const { executor } = createAppRuntime({
        modelProvider: app.modelProvider,
        modelName: app.modelName,
        temperature: app.temperature,
        maxTokens: app.maxTokens,
        systemPrompt: ragSystemPrompt,
        enabledTools: app.enabledTools,
      }, eventBus, logger);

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
        const result = await executor.run(convId, enhancedMessage);

        log.info('Chat completed', {
          appId,
          conversationId: convId,
          steps: result.totalSteps,
          tokens: result.totalTokens,
          durationMs: result.totalDurationMs,
        });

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
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        log.error('Chat failed', { appId, conversationId: convId, error: msg });
        sendSSE(res, { event: 'error', data: { error: msg } });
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
