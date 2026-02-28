import { RouteContext, json } from '../router';
import { savedWorkflowService } from '../../platform';
import { Logger } from '../../observability/logger';

interface SavedWorkflowHandlerDeps {
  logger: Logger;
}

export function createSavedWorkflowHandlers(deps: SavedWorkflowHandlerDeps) {
  const log = deps.logger.child('SavedWorkflowAPI');

  return {
    /** POST /api/workflows */
    async saveWorkflow({ body, res }: RouteContext): Promise<void> {
      const { name, description, graph } = body || {};
      if (!name || !graph?.nodes) {
        return json(res, { error: 'name and graph are required' }, 400);
      }

      const saved = await savedWorkflowService.save({
        name,
        description,
        graph: JSON.stringify(graph),
      });

      log.info('Workflow saved', { id: saved.id, name, nodeCount: graph.nodes.length });
      json(res, saved, 201);
    },

    /** GET /api/workflows */
    async listWorkflows({ res }: RouteContext): Promise<void> {
      const list = await savedWorkflowService.list();
      log.debug('Workflows listed', { count: list.length });
      json(res, list);
    },

    /** GET /api/workflows/:id */
    async getWorkflowById({ params, res }: RouteContext): Promise<void> {
      const wf = await savedWorkflowService.findById(params.id);
      if (!wf) {
        log.warn('Workflow not found', { id: params.id });
        return json(res, { error: 'Workflow not found' }, 404);
      }
      log.debug('Workflow fetched', { id: params.id, name: wf.name });
      json(res, { ...wf, graph: JSON.parse(wf.graph) });
    },

    /** PUT /api/workflows/:id */
    async update({ params, body, res }: RouteContext): Promise<void> {
      const data: Record<string, unknown> = {};
      if (body?.name) data.name = body.name;
      if (body?.description !== undefined) data.description = body.description;
      if (body?.graph?.nodes) data.graph = JSON.stringify(body.graph);

      const updated = await savedWorkflowService.update(params.id, data as any);
      log.info('Workflow updated', { id: params.id, fields: Object.keys(data) });
      json(res, updated);
    },

    /** DELETE /api/workflows/:id */
    async deleteWorkflow({ params, res }: RouteContext): Promise<void> {
      await savedWorkflowService.delete(params.id);
      log.info('Workflow deleted', { id: params.id });
      json(res, { ok: true });
    },
  };
}
