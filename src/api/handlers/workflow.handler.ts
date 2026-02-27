import { RouteContext, json } from '../router';
import { WorkflowGraph } from '../../types';
import { WorkflowService } from '../../workflow/workflow.service';
import { appService } from '../../platform';
import { Logger } from '../../observability/logger';

interface WorkflowHandlerDeps {
  workflowService: WorkflowService;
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
  };
}
