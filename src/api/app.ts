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

export function createApp(options?: ContainerOptions) {
  const container = createContainer(options);
  const router = new Router();

  router.use(createAuthMiddleware(container.gate, [Permission.MODEL_ACCESS]));

  const health = createHealthHandlers();
  const agent = createAgentHandlers(container);
  const tool = createToolHandlers(container);
  const metrics = createMetricsHandlers(container);
  const dag = createDAGHandlers();
  const sse = createSSEHandler(container.eventBus);
  const dashboard = createDashboardHandlers();

  // API（需要认证）
  router.get('/api/health', health.check);
  router.post('/api/agent/run', agent.run);
  router.post('/api/agent/stream', agent.stream);
  router.get('/api/sessions/:id/messages', agent.getMessages);
  router.get('/api/tools', tool.list);
  router.get('/api/metrics', metrics.getMetrics);
  router.get('/api/logs', metrics.getLogs);
  router.post('/api/dag/run', dag.run);

  // SSE 实时事件流（跳过认证中间件）
  router.get('/api/events', sse.stream, { skipMiddleware: true });

  // UI（跳过认证中间件）
  router.get('/', dashboard.serve, { skipMiddleware: true });

  return router;
}
