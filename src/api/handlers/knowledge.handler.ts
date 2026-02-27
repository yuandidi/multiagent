import { RouteContext, json } from '../router';
import { KnowledgeService } from '../../knowledge';
import { Logger } from '../../observability/logger';

interface KnowledgeHandlerDeps {
  knowledgeService: KnowledgeService;
  logger: Logger;
}

export function createKnowledgeHandlers(deps: KnowledgeHandlerDeps) {
  const { knowledgeService } = deps;
  const log = deps.logger.child('KnowledgeAPI');

  return {
    // ─── Dataset ───

    async createDataset({ body, res }: RouteContext): Promise<void> {
      const { workspaceId, name, description, chunkSize, chunkOverlap } = body || {};
      if (!workspaceId || !name) {
        return json(res, { error: 'workspaceId and name are required' }, 400);
      }
      const dataset = await knowledgeService.createDataset({
        workspaceId, name, description, chunkSize, chunkOverlap,
      });
      json(res, dataset, 201);
    },

    async listDatasets({ params, res }: RouteContext): Promise<void> {
      const datasets = await knowledgeService.listDatasets(params.workspaceId);
      json(res, datasets);
    },

    async getDataset({ params, res }: RouteContext): Promise<void> {
      const dataset = await knowledgeService.getDataset(params.id);
      if (!dataset) return json(res, { error: 'Dataset not found' }, 404);
      json(res, dataset);
    },

    async deleteDataset({ params, res }: RouteContext): Promise<void> {
      await knowledgeService.deleteDataset(params.id);
      json(res, { ok: true });
    },

    // ─── Document ───

    async addDocument({ params, body, res }: RouteContext): Promise<void> {
      const { name, content, contentType } = body || {};
      if (!name || !content) {
        return json(res, { error: 'name and content are required' }, 400);
      }
      try {
        const doc = await knowledgeService.addDocument(params.datasetId, {
          name, content, contentType,
        });
        json(res, doc, 201);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Add document failed', { datasetId: params.datasetId, error: msg });
        json(res, { error: msg }, 500);
      }
    },

    async listDocuments({ params, res }: RouteContext): Promise<void> {
      const docs = await knowledgeService.getDocuments(params.datasetId);
      json(res, docs);
    },

    async deleteDocument({ params, res }: RouteContext): Promise<void> {
      await knowledgeService.deleteDocument(params.id);
      json(res, { ok: true });
    },

    // ─── Retrieval ───

    async retrieve({ body, res }: RouteContext): Promise<void> {
      const { query, datasetIds, topK, minScore } = body || {};
      if (!query) {
        return json(res, { error: 'query is required' }, 400);
      }
      try {
        const results = await knowledgeService.retrieve(query, {
          datasetIds, topK, minScore,
        });
        json(res, { results, count: results.length });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Retrieval failed', { error: msg });
        json(res, { error: msg }, 500);
      }
    },
  };
}
