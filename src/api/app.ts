import { Permission } from '../types';
import { Router } from './router';
import { createAuthMiddleware } from './middleware';
import { createContainer, ContainerOptions } from './container';
import { createHealthHandlers } from './handlers/health.handler';
import { createAgentHandlers } from './handlers/agent.handler';
import { createToolHandlers } from './handlers/tool.handler';
import { createMetricsHandlers } from './handlers/metrics.handler';
import { createDashboardHandlers } from './handlers/dashboard.handler';
import { createSSEHandler } from './handlers/sse.handler';
import { createDAGHandlers } from './handlers/dag.handler';
import { createUserHandlers } from './handlers/user.handler';
import { createWorkspaceHandlers } from './handlers/workspace.handler';
import { createAppHandlers } from './handlers/app.handler';
import { createConversationHandlers } from './handlers/conversation.handler';
import { createPlatformChatHandlers } from './handlers/platform-chat.handler';

export function createApp(options?: ContainerOptions) {
  const container = createContainer(options);
  const router = new Router();

  router.use(createAuthMiddleware(container.gate, [Permission.MODEL_ACCESS]));

  const health = createHealthHandlers();
  const agent = createAgentHandlers({
    model: container.model,
    memory: container.memory,
    toolRegistry: container.toolRegistry,
    toolExecutor: container.toolExecutor,
    eventBus: container.eventBus,
  });
  const tool = createToolHandlers({ toolRegistry: container.toolRegistry });
  const metrics = createMetricsHandlers({ costAnalyzer: container.costAnalyzer, logger: container.logger });
  const dag = createDAGHandlers();
  const sse = createSSEHandler(container.eventBus);
  const dashboard = createDashboardHandlers();

  // 平台 API（跳过原有 API Key 认证，后续用自己的 session 鉴权）
  const user = createUserHandlers();
  const workspace = createWorkspaceHandlers();
  const app = createAppHandlers();
  const conversation = createConversationHandlers();
  const platformChat = createPlatformChatHandlers(container.eventBus);

  // ========== Agent Runtime API（需要 API Key 认证）==========
  router.get('/api/health', health.check);
  router.post('/api/agent/run', agent.run);
  router.post('/api/agent/stream', agent.stream);
  router.get('/api/sessions/:id/messages', agent.getMessages);
  router.get('/api/tools', tool.list);
  router.get('/api/metrics', metrics.getMetrics);
  router.get('/api/logs', metrics.getLogs);
  router.post('/api/dag/run', dag.run);

  // ========== 平台管理 API（跳过 API Key 中间件）==========
  // 用户
  router.post('/api/users/register', user.register, { skipMiddleware: true });
  router.post('/api/users/login', user.login, { skipMiddleware: true });
  router.get('/api/users/:id', user.getUser, { skipMiddleware: true });

  // 工作空间
  router.post('/api/workspaces', workspace.create, { skipMiddleware: true });
  router.get('/api/workspaces', workspace.list, { skipMiddleware: true });
  router.get('/api/workspaces/:id', workspace.get, { skipMiddleware: true });
  router.get('/api/workspaces/:id/members', workspace.getMembers, { skipMiddleware: true });

  // Agent App
  router.post('/api/workspaces/:workspaceId/apps', app.create, { skipMiddleware: true });
  router.get('/api/workspaces/:workspaceId/apps', app.list, { skipMiddleware: true });
  router.get('/api/apps/:id', app.get, { skipMiddleware: true });
  router.put('/api/apps/:id', app.update, { skipMiddleware: true });
  router.delete('/api/apps/:id', app.remove, { skipMiddleware: true });
  router.post('/api/apps/:id/publish', app.publish, { skipMiddleware: true });

  // 对话管理
  router.post('/api/apps/:appId/conversations', conversation.create, { skipMiddleware: true });
  router.get('/api/apps/:appId/conversations', conversation.list, { skipMiddleware: true });
  router.get('/api/conversations/:id/messages', conversation.getMessages, { skipMiddleware: true });
  router.delete('/api/conversations/:id', conversation.remove, { skipMiddleware: true });

  // 平台对话（核心闭环 — App 驱动的流式聊天）
  router.post('/api/apps/:appId/chat', platformChat.chat, { skipMiddleware: true });

  // SSE 实时事件流
  router.get('/api/events', sse.stream, { skipMiddleware: true });

  // UI
  router.get('/', dashboard.serve, { skipMiddleware: true });

  return router;
}
