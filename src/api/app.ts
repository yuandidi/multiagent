import { Permission } from '../types';
import { Router } from './router';
import { createAuthMiddleware } from './middleware';
import { createContainer } from './container';
import { createHealthHandlers } from './handlers/health.handler';
import { createAgentHandlers } from './handlers/agent.handler';
import { createToolHandlers } from './handlers/tool.handler';
import { createDashboardHandlers } from './handlers/dashboard.handler';

/**
 * 创建应用
 * 职责单一：路由注册，把 URL 路径映射到对应的 handler
 */
export function createApp() {
  const container = createContainer();
  const router = new Router();

  // 中间件
  router.use(createAuthMiddleware(container.gate, [Permission.MODEL_ACCESS]));

  // 处理器
  const health = createHealthHandlers();
  const agent = createAgentHandlers(container);
  const tool = createToolHandlers(container);
  const dashboard = createDashboardHandlers();

  // 路由表 — API（需要认证）
  router.get('/api/health', health.check);
  router.post('/api/agent/run', agent.run);
  router.get('/api/sessions/:id/messages', agent.getMessages);
  router.get('/api/tools', tool.list);

  // 路由表 — UI（跳过认证中间件）
  router.get('/', dashboard.serve, { skipMiddleware: true });

  return router;
}
