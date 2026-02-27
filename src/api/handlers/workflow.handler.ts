import { RouteContext, json } from '../router';
import { ModelProvider, WorkflowGraph } from '../../types';
import { WorkflowService } from '../../workflow/workflow.service';
import { generateWorkflow, generateAgentsOnly, generateInnerForAgent } from '../../workflow/workflow-planner';
import { appService, savedWorkflowService } from '../../platform';
import { Logger } from '../../observability/logger';

interface WorkflowHandlerDeps {
  workflowService: WorkflowService;
  model: ModelProvider;
  logger: Logger;
}

export function createWorkflowHandlers(deps: WorkflowHandlerDeps) {
  const log = deps.logger.child('WorkflowAPI');

  return {
    /**
     * POST /api/workflow/run
     * body: { graph: WorkflowGraph, input: string }
     *
     * 直接执行一个工作流 JSON（调试用）
     */
    async run({ body, res }: RouteContext): Promise<void> {
      const { graph, input } = body || {};
      if (!graph?.nodes || !input) {
        return json(res, { error: 'graph and input are required' }, 400);
      }

      log.info('Workflow run requested', { nodeCount: graph.nodes?.length });

      try {
        const result = await deps.workflowService.execute(graph as WorkflowGraph, { input });
        json(res, result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Workflow execution failed', { error: msg });
        json(res, { error: msg }, 500);
      }
    },

    /**
     * POST /api/apps/:appId/workflow/run
     * body: { input: string }
     *
     * 执行 App 关联的工作流
     */
    async runAppWorkflow({ params, body, res }: RouteContext): Promise<void> {
      const { appId } = params;
      const { input } = body || {};

      if (!input) {
        return json(res, { error: 'input is required' }, 400);
      }

      const app = await appService.findById(appId);
      if (!app) {
        return json(res, { error: 'App not found' }, 404);
      }

      if (app.type !== 'WORKFLOW') {
        return json(res, { error: 'App is not a workflow type' }, 400);
      }

      if (!app.workflowGraph) {
        return json(res, { error: 'App has no workflow configured' }, 400);
      }

      let graph: WorkflowGraph;
      try {
        graph = JSON.parse(app.workflowGraph);
      } catch (err) {
        log.error('Invalid workflow graph JSON', { appId, error: err instanceof Error ? err.message : String(err) });
        return json(res, { error: 'Invalid workflow graph JSON' }, 400);
      }

      log.info('App workflow execution started', { appId, appName: app.name });

      try {
        const result = await deps.workflowService.execute(graph, { input });
        json(res, result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('App workflow execution failed', { appId, error: msg });
        json(res, { error: msg }, 500);
      }
    },

    /**
     * PUT /api/apps/:appId/workflow
     * body: WorkflowGraph
     *
     * 保存工作流到 App
     */
    async saveWorkflow({ params, body, res }: RouteContext): Promise<void> {
      const { appId } = params;

      if (!body?.nodes) {
        return json(res, { error: 'Workflow graph (nodes) is required' }, 400);
      }

      const app = await appService.update(appId, {
        workflowGraph: JSON.stringify(body),
      });

      log.info('Workflow saved', { appId, nodeCount: body.nodes?.length, edgeCount: body.edges?.length });
      json(res, { ok: true, workflowGraph: body });
    },

    /**
     * GET /api/apps/:appId/workflow
     *
     * 获取 App 的工作流
     */
    async getWorkflow({ params, res }: RouteContext): Promise<void> {
      const { appId } = params;
      const app = await appService.findById(appId);
      if (!app) {
        log.warn('getWorkflow: app not found', { appId });
        return json(res, { error: 'App not found' }, 404);
      }

      const graph = app.workflowGraph ? JSON.parse(app.workflowGraph) : null;
      log.debug('Workflow fetched', { appId, hasGraph: !!graph });
      json(res, { graph });
    },

    /**
     * POST /api/workflow/generate
     * body: { task: string, autoRun?: boolean }
     *
     * AI 自动编排：根据任务描述生成完整 WorkflowGraph
     */
    async generate({ body, res }: RouteContext): Promise<void> {
      const { task, autoRun } = body || {};
      if (!task || typeof task !== 'string') {
        return json(res, { error: 'task (string) is required' }, 400);
      }

      log.info('Workflow generation requested', { taskLength: task.length, autoRun: !!autoRun });
      const start = Date.now();

      try {
        const graph = await generateWorkflow(task, { model: deps.model, logger: deps.logger });

        log.info('Workflow generated', {
          nodeCount: graph.nodes.length,
          edgeCount: graph.edges.length,
          durationMs: Date.now() - start,
        });

        if (autoRun) {
          log.info('Auto-running generated workflow');
          const result = await deps.workflowService.execute(graph, { input: task });
          return json(res, { graph, result });
        }

        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Workflow generation failed', { error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },

    /**
     * POST /api/workflow/generate-agents
     * body: { task: string }
     *
     * 仅生成外层 Agent 拓扑（不含内部工作流）
     */
    async generateAgents({ body, res }: RouteContext): Promise<void> {
      const { task } = body || {};
      if (!task || typeof task !== 'string') {
        return json(res, { error: 'task (string) is required' }, 400);
      }

      log.info('Agent topology generation requested', { taskLength: task.length });
      const start = Date.now();

      try {
        const graph = await generateAgentsOnly(task, { model: deps.model, logger: deps.logger });
        log.info('Agent topology generated', {
          nodeCount: graph.nodes.length,
          edgeCount: graph.edges.length,
          durationMs: Date.now() - start,
        });
        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Agent topology generation failed', { error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },

    /**
     * POST /api/workflow/generate-inner
     * body: { agentName: string, role: string, systemPrompt: string, taskContext: string }
     *
     * 为单个 Agent 生成内部工作流
     */
    async generateInner({ body, res }: RouteContext): Promise<void> {
      const { agentName, role, systemPrompt, taskContext } = body || {};
      if (!agentName || !role || !systemPrompt) {
        return json(res, { error: 'agentName, role, systemPrompt are required' }, 400);
      }

      log.info('Inner workflow generation requested', { agentName });
      const start = Date.now();

      try {
        const graph = await generateInnerForAgent(
          { name: agentName, role, systemPrompt },
          taskContext || '',
          { model: deps.model, logger: deps.logger },
        );
        log.info('Inner workflow generated', {
          agentName,
          nodeCount: graph.nodes.length,
          edgeCount: graph.edges.length,
          durationMs: Date.now() - start,
        });
        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Inner workflow generation failed', { agentName, error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },

    // ─── Saved Workflows CRUD ───

    /**
     * POST /api/workflows
     * body: { name: string, description?: string, graph: WorkflowGraph }
     */
    async saveWorkflowStandalone({ body, res }: RouteContext): Promise<void> {
      const { name, description, graph } = body || {};
      if (!name || !graph?.nodes) {
        return json(res, { error: 'name and graph are required' }, 400);
      }
      const saved = await savedWorkflowService.save({
        name,
        description,
        graph: JSON.stringify(graph),
      });
      log.info('Workflow saved', { id: saved.id, name });
      json(res, saved, 201);
    },

    /** GET /api/workflows */
    async listWorkflows({ res }: RouteContext): Promise<void> {
      const list = await savedWorkflowService.list();
      json(res, list);
    },

    /** GET /api/workflows/:id */
    async getWorkflowById({ params, res }: RouteContext): Promise<void> {
      const wf = await savedWorkflowService.findById(params.id);
      if (!wf) return json(res, { error: 'Workflow not found' }, 404);
      json(res, { ...wf, graph: JSON.parse(wf.graph) });
    },

    /** PUT /api/workflows/:id */
    async updateWorkflow({ params, body, res }: RouteContext): Promise<void> {
      const data: Record<string, unknown> = {};
      if (body?.name) data.name = body.name;
      if (body?.description !== undefined) data.description = body.description;
      if (body?.graph?.nodes) data.graph = JSON.stringify(body.graph);
      const updated = await savedWorkflowService.update(params.id, data as any);
      json(res, updated);
    },

    /** DELETE /api/workflows/:id */
    async deleteWorkflow({ params, res }: RouteContext): Promise<void> {
      await savedWorkflowService.delete(params.id);
      json(res, { ok: true });
    },
  };
}
