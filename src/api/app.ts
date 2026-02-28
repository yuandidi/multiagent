import { Permission } from '../types';
import { Router } from './router';
import { createAuthMiddleware } from './middleware';
import { createRequestLogger } from './request-logger.middleware';
import { createContainer, ContainerOptions } from './container';
import { createHealthHandlers } from './handlers/health.handler';
import { createAgentHandlers } from './handlers/agent.handler';
import { createToolHandlers } from './handlers/tool.handler';
import { createMetricsHandlers } from './handlers/metrics.handler';
import { createSSEHandler } from './handlers/sse.handler';
import { createDAGHandlers } from './handlers/dag.handler';
import { createUserHandlers } from './handlers/user.handler';
import { createWorkspaceHandlers } from './handlers/workspace.handler';
import { createAppHandlers } from './handlers/app.handler';
import { createConversationHandlers } from './handlers/conversation.handler';
import { createPlatformChatHandlers } from './handlers/platform-chat.handler';
import { createKnowledgeHandlers } from './handlers/knowledge.handler';
import { createWorkflowHandlers } from './handlers/workflow.handler';
import { createSavedWorkflowHandlers } from './handlers/saved-workflow.handler';

export function createApp(options?: ContainerOptions) {
  const container = createContainer(options);
  const router = new Router();

  router.useGlobal(createRequestLogger(container.logger));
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
  // 平台 API（跳过原有 API Key 认证，后续用自己的 session 鉴权）
  const user = createUserHandlers();
  const workspace = createWorkspaceHandlers();
  const app = createAppHandlers();
  const conversation = createConversationHandlers();
  const platformChat = createPlatformChatHandlers(container.eventBus, container.logger, container.knowledgeService);
  const workflow = createWorkflowHandlers({
    workflowService: container.workflowService,
    model: container.model,
    logger: container.logger,
  });
  const knowledge = createKnowledgeHandlers({
    knowledgeService: container.knowledgeService,
    logger: container.logger,
  });
  const savedWorkflow = createSavedWorkflowHandlers({ logger: container.logger });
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

  // 知识库
  router.post('/api/datasets', knowledge.createDataset, { skipMiddleware: true });
  router.get('/api/workspaces/:workspaceId/datasets', knowledge.listDatasets, { skipMiddleware: true });
  router.get('/api/datasets/:id', knowledge.getDataset, { skipMiddleware: true });
  router.delete('/api/datasets/:id', knowledge.deleteDataset, { skipMiddleware: true });
  router.post('/api/datasets/:datasetId/documents', knowledge.addDocument, { skipMiddleware: true });
  router.get('/api/datasets/:datasetId/documents', knowledge.listDocuments, { skipMiddleware: true });
  router.delete('/api/documents/:id', knowledge.deleteDocument, { skipMiddleware: true });
  router.post('/api/knowledge/retrieve', knowledge.retrieve, { skipMiddleware: true });

  // 工作流
  router.post('/api/workflow/run', workflow.runWorkflow, { skipMiddleware: true });
  router.post('/api/workflow/run-stream', workflow.runStream, { skipMiddleware: true });
  router.post('/api/workflow/generate', workflow.generateWorkflow, { skipMiddleware: true });
  router.post('/api/workflow/generate-agents', workflow.generateAgents, { skipMiddleware: true });
  router.post('/api/workflow/generate-inner', workflow.generateInnerWorkflow, { skipMiddleware: true });
  router.post('/api/apps/:appId/workflow/run', workflow.runAppWorkflow, { skipMiddleware: true });
  router.put('/api/apps/:appId/workflow', workflow.saveWorkflow, { skipMiddleware: true });
  router.get('/api/apps/:appId/workflow', workflow.getWorkflow, { skipMiddleware: true });

  // 独立保存的工作流
  router.post('/api/workflows', savedWorkflow.saveWorkflow, { skipMiddleware: true });
  router.get('/api/workflows', savedWorkflow.listWorkflows, { skipMiddleware: true });
  router.get('/api/workflows/:id', savedWorkflow.getWorkflowById, { skipMiddleware: true });
  router.put('/api/workflows/:id', savedWorkflow.update, { skipMiddleware: true });
  router.delete('/api/workflows/:id', savedWorkflow.deleteWorkflow, { skipMiddleware: true });

  // 平台对话（核心闭环 — App 驱动的流式聊天）
  router.post('/api/apps/:appId/chat', platformChat.chat, { skipMiddleware: true });

  // SSE 实时事件流
  router.get('/api/events', sse.stream, { skipMiddleware: true });

  return { router, container };
}
