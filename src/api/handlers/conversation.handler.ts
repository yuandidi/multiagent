import { RouteContext, json } from '../router';
import { conversationService } from '../../platform';

export function createConversationHandlers() {
  return {
    /** POST /api/apps/:appId/conversations */
    async create({ params, body, res }: RouteContext): Promise<void> {
      const conv = await conversationService.create(
        params.appId,
        body?.userId,
        body?.title,
      );
      json(res, conv, 201);
    },

    /** GET /api/apps/:appId/conversations */
    async list({ params, query, res }: RouteContext): Promise<void> {
      const limit = parseInt(query.limit || '20');
      const offset = parseInt(query.offset || '0');
      const convs = await conversationService.listByApp(params.appId, limit, offset);
      json(res, convs);
    },

    /** GET /api/conversations/:id/messages */
    async getMessages({ params, res }: RouteContext): Promise<void> {
      const messages = await conversationService.getMessages(params.id);
      json(res, messages);
    },

    /** DELETE /api/conversations/:id */
    async remove({ params, res }: RouteContext): Promise<void> {
      await conversationService.delete(params.id);
      json(res, { ok: true });
    },
  };
}
