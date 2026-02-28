import { RouteContext, json } from '../router';
import { ModelProvider, WorkflowGraph, TaskStatus } from '../../types';
import { WorkflowService } from '../../workflow/workflow.service';
import { generateWorkflow, generateAgentsOnly, generateInnerForAgent } from '../../workflow/workflow-planner';
import { appService } from '../../platform';
import { Logger } from '../../observability/logger';

interface WorkflowHandlerDeps {
  workflowService: WorkflowService;
  model: ModelProvider;
  logger: Logger;
}

/**
 * 工作流 Handler — 执行与 AI 生成
 *
 * 职责：工作流的运行（同步/SSE）和 AI 自动编排
 * 独立保存的 CRUD 拆分至 saved-workflow.handler.ts
 */
export function createWorkflowHandlers(deps: WorkflowHandlerDeps) {
  const log = deps.logger.child('WorkflowAPI');

  return {
    /**
     * POST /api/workflow/run
     * body: { graph: WorkflowGraph, input: string }
     */
    async runWorkflow({ body, res }: RouteContext): Promise<void> {
      const { graph, input } = body || {};
      if (!graph?.nodes || !input) {
        return json(res, { error: 'graph and input are required' }, 400);
      }

      log.info('Workflow run requested', { nodeCount: graph.nodes?.length });

      try {
        const result = await deps.workflowService.executeWorkflow(graph as WorkflowGraph, { input });
        log.info('Workflow run completed', { success: result.success, durationMs: result.totalDurationMs });
        json(res, result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Workflow execution failed', { error: msg });
        json(res, { error: msg }, 500);
      }
    },

    /**
     * POST /api/workflow/run-stream
     * body: { graph: WorkflowGraph, input: string }
     *
     * SSE 流式执行：实时推送节点状态变更
     */
    async runStream({ body, res }: RouteContext): Promise<void> {
      const { graph, input } = body || {};
      if (!graph?.nodes || !input) {
        return json(res, { error: 'graph and input are required' }, 400);
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const send = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      for (const node of graph.nodes) {
        send('node_status', { nodeId: node.id, status: 'PENDING' });
      }

      log.info('Workflow SSE run started', { nodeCount: graph.nodes?.length });

      try {
        const result = await deps.workflowService.executeWorkflow(
          graph as WorkflowGraph,
          { input },
          {
            onNodeStatusChange: (nodeId, status, nodeResult, error) => {
              const output = status === TaskStatus.COMPLETED
                ? (typeof nodeResult === 'string' ? nodeResult.slice(0, 200) : undefined)
                : undefined;
              send('node_status', { nodeId, status, output, error });
            },
          },
        );

        log.info('Workflow SSE run completed', { success: result.success, durationMs: result.totalDurationMs });
        send('done', result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Workflow SSE execution failed', { error: msg });
        send('error', { error: msg });
      } finally {
        res.end();
      }
    },

    /**
     * POST /api/apps/:appId/workflow/run
     * body: { input: string }
     */
    async runAppWorkflow({ params, body, res }: RouteContext): Promise<void> {
      const { appId } = params;
      const { input } = body || {};

      if (!input) {
        return json(res, { error: 'input is required' }, 400);
      }

      const app = await appService.findById(appId);
      if (!app) return json(res, { error: 'App not found' }, 404);
      if (app.type !== 'WORKFLOW') return json(res, { error: 'App is not a workflow type' }, 400);
      if (!app.workflowGraph) return json(res, { error: 'App has no workflow configured' }, 400);

      let graph: WorkflowGraph;
      try {
        graph = JSON.parse(app.workflowGraph);
      } catch (err) {
        log.error('Invalid workflow graph JSON', { appId, error: err instanceof Error ? err.message : String(err) });
        return json(res, { error: 'Invalid workflow graph JSON' }, 400);
      }

      log.info('App workflow execution started', { appId, appName: app.name });

      try {
        const result = await deps.workflowService.executeWorkflow(graph, { input });
        log.info('App workflow execution completed', { appId, success: result.success, durationMs: result.totalDurationMs });
        json(res, result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('App workflow execution failed', { appId, error: msg });
        json(res, { error: msg }, 500);
      }
    },

    /** PUT /api/apps/:appId/workflow */
    async saveWorkflow({ params, body, res }: RouteContext): Promise<void> {
      const { appId } = params;
      if (!body?.nodes) {
        return json(res, { error: 'Workflow graph (nodes) is required' }, 400);
      }

      await appService.update(appId, { workflowGraph: JSON.stringify(body) });
      log.info('App workflow saved', { appId, nodeCount: body.nodes?.length, edgeCount: body.edges?.length });
      json(res, { ok: true, workflowGraph: body });
    },

    /** GET /api/apps/:appId/workflow */
    async getWorkflow({ params, res }: RouteContext): Promise<void> {
      const { appId } = params;
      const app = await appService.findById(appId);
      if (!app) {
        log.warn('getWorkflow: app not found', { appId });
        return json(res, { error: 'App not found' }, 404);
      }

      const graph = app.workflowGraph ? JSON.parse(app.workflowGraph) : null;
      log.debug('App workflow fetched', { appId, hasGraph: !!graph });
      json(res, { graph });
    },

    // ─── AI Generation ───

    /** POST /api/workflow/generate — 完整生成（Agent 拓扑 + 内部工作流） */
    async generateWorkflow({ body, res }: RouteContext): Promise<void> {
      const { task, autoRun } = body || {};
      if (!task || typeof task !== 'string') {
        return json(res, { error: 'task (string) is required' }, 400);
      }

      log.info('Full workflow generation requested', { taskLength: task.length, autoRun: !!autoRun });
      const start = Date.now();

      try {
        const graph = await generateWorkflow(task, { model: deps.model, logger: deps.logger });
        log.info('Full workflow generated', { nodeCount: graph.nodes.length, edgeCount: graph.edges.length, durationMs: Date.now() - start });

        if (autoRun) {
          log.info('Auto-running generated workflow');
          const result = await deps.workflowService.executeWorkflow(graph, { input: task });
          return json(res, { graph, result });
        }

        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Full workflow generation failed', { error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },

    /** POST /api/workflow/generate-agents — 仅生成外层 Agent 拓扑 */
    async generateAgents({ body, res }: RouteContext): Promise<void> {
      const { task } = body || {};
      if (!task || typeof task !== 'string') {
        return json(res, { error: 'task (string) is required' }, 400);
      }

      log.info('Agent topology generation requested', { taskLength: task.length });
      const start = Date.now();

      try {
        const graph = await generateAgentsOnly(task, { model: deps.model, logger: deps.logger });
        log.info('Agent topology generated', { nodeCount: graph.nodes.length, edgeCount: graph.edges.length, durationMs: Date.now() - start });
        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Agent topology generation failed', { error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },

    /** POST /api/workflow/generate-inner — 为单个 Agent 生成内部工作流 */
    async generateInnerWorkflow({ body, res }: RouteContext): Promise<void> {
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
        log.info('Inner workflow generated', { agentName, nodeCount: graph.nodes.length, edgeCount: graph.edges.length, durationMs: Date.now() - start });
        json(res, { graph });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Inner workflow generation failed', { agentName, error: msg, durationMs: Date.now() - start });
        json(res, { error: msg }, 500);
      }
    },
  };
}
