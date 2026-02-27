import { RouteContext, json } from '../router';
import { workspaceService } from '../../platform';

export function createWorkspaceHandlers() {
  return {
    /** POST /api/workspaces */
    async create({ body, req, res }: RouteContext): Promise<void> {
      const userId = req.headers['x-user-id'] as string;
      if (!userId) return json(res, { error: 'x-user-id header required' }, 401);
      if (!body?.name) return json(res, { error: 'name is required' }, 400);

      const workspace = await workspaceService.create({
        name: body.name,
        description: body.description,
        ownerId: userId,
      });

      json(res, workspace, 201);
    },

    /** GET /api/workspaces */
    async list({ req, res }: RouteContext): Promise<void> {
      const userId = req.headers['x-user-id'] as string;
      if (!userId) return json(res, { error: 'x-user-id header required' }, 401);

      const workspaces = await workspaceService.findByUser(userId);
      json(res, workspaces);
    },

    /** GET /api/workspaces/:id */
    async get({ params, res }: RouteContext): Promise<void> {
      const workspace = await workspaceService.findById(params.id);
      if (!workspace) return json(res, { error: 'Workspace not found' }, 404);
      json(res, workspace);
    },

    /** GET /api/workspaces/:id/members */
    async getMembers({ params, res }: RouteContext): Promise<void> {
      const members = await workspaceService.getMembers(params.id);
      json(res, members);
    },
  };
}
