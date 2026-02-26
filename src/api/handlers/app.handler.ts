import { RouteContext, json } from '../router';
import { appService, conversationService } from '../../platform';

export function createAppHandlers() {
  return {
    /**
     * POST /api/workspaces/:workspaceId/apps
     * body: { name, description?, type?, modelProvider?, modelName?, systemPrompt?, ... }
     */
    async create({ params, body, res }: RouteContext): Promise<void> {
      if (!body?.name) return json(res, { error: 'name is required' }, 400);

      const app = await appService.create({
        workspaceId: params.workspaceId,
        name: body.name,
        description: body.description,
        icon: body.icon,
        type: body.type,
        modelProvider: body.modelProvider,
        modelName: body.modelName,
        temperature: body.temperature,
        maxTokens: body.maxTokens,
        systemPrompt: body.systemPrompt,
        enabledTools: body.enabledTools,
      });

      json(res, app, 201);
    },

    /**
     * GET /api/workspaces/:workspaceId/apps
     */
    async list({ params, res }: RouteContext): Promise<void> {
      const apps = await appService.listByWorkspace(params.workspaceId);
      json(res, apps);
    },

    /**
     * GET /api/apps/:id
     */
    async get({ params, res }: RouteContext): Promise<void> {
      const app = await appService.findById(params.id);
      if (!app) return json(res, { error: 'App not found' }, 404);
      json(res, app);
    },

    /**
     * PUT /api/apps/:id
     */
    async update({ params, body, res }: RouteContext): Promise<void> {
      const app = await appService.update(params.id, body);
      json(res, app);
    },

    /**
     * DELETE /api/apps/:id
     */
    async remove({ params, res }: RouteContext): Promise<void> {
      await appService.delete(params.id);
      json(res, { ok: true });
    },

    /**
     * POST /api/apps/:id/publish
     */
    async publish({ params, res }: RouteContext): Promise<void> {
      const app = await appService.publish(params.id);
      json(res, app);
    },
  };
}

export function createConversationHandlers() {
  return {
    /**
     * POST /api/apps/:appId/conversations
     * body: { userId?, title? }
     */
    async create({ params, body, res }: RouteContext): Promise<void> {
      const conv = await conversationService.create(
        params.appId,
        body?.userId,
        body?.title,
      );
      json(res, conv, 201);
    },

    /**
     * GET /api/apps/:appId/conversations
     */
    async list({ params, query, res }: RouteContext): Promise<void> {
      const limit = parseInt(query.limit || '20');
      const offset = parseInt(query.offset || '0');
      const convs = await conversationService.listByApp(params.appId, limit, offset);
      json(res, convs);
    },

    /**
     * GET /api/conversations/:id/messages
     */
    async getMessages({ params, res }: RouteContext): Promise<void> {
      const messages = await conversationService.getMessages(params.id);
      json(res, messages);
    },

    /**
     * DELETE /api/conversations/:id
     */
    async remove({ params, res }: RouteContext): Promise<void> {
      await conversationService.delete(params.id);
      json(res, { ok: true });
    },
  };
}
