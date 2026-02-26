import { Permission } from '../types';
import { Router } from './router';
import { createAuthMiddleware } from './middleware';
import { createContainer } from './container';
import { createHealthHandlers } from './handlers/health.handler';
import { createAgentHandlers } from './handlers/agent.handler';
import { createToolHandlers } from './handlers/tool.handler';

/**
 * 创建应用
 * 职责单一：路由注册，把 URL 路径映射到对应的 handler
 */
export function createApp() {
  const container = createContainer();
  const router = new Router();

  // 中间件
  router.use(createAuthMiddleware(container.gate, [Permission.MODEL_ACCESS]));

  // 处理器（统一使用 createXxxHandlers 工厂模式）
  const health = createHealthHandlers();
  const agent = createAgentHandlers(container);
  const tool = createToolHandlers(container);

  // 路由表
  router.get('/api/health', health.check);
  router.post('/api/agent/run', agent.run);
  router.get('/api/sessions/:id/messages', agent.getMessages);
  router.get('/api/tools', tool.list);

  return router;
}
