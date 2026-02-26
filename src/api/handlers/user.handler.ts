import { RouteContext, json } from '../router';
import { userService, workspaceService } from '../../platform';

export function createUserHandlers() {
  return {
    /**
     * POST /api/users/register
     * body: { email, name, password }
     */
    async register({ body, res }: RouteContext): Promise<void> {
      if (!body?.email || !body?.name || !body?.password) {
        return json(res, { error: 'email, name, password are required' }, 400);
      }

      const existing = await userService.findByEmail(body.email);
      if (existing) {
        return json(res, { error: 'Email already registered' }, 409);
      }

      const user = await userService.create({
        email: body.email,
        name: body.name,
        password: body.password, // 生产环境应先 bcrypt hash
      });

      json(res, { id: user.id, email: user.email, name: user.name }, 201);
    },

    /**
     * POST /api/users/login
     * body: { email, password }
     * 简化版：返回 userId 作为 token（生产应使用 JWT）
     */
    async login({ body, res }: RouteContext): Promise<void> {
      if (!body?.email || !body?.password) {
        return json(res, { error: 'email and password are required' }, 400);
      }

      const user = await userService.findByEmail(body.email);
      if (!user || user.password !== body.password) {
        return json(res, { error: 'Invalid credentials' }, 401);
      }

      json(res, { token: user.id, user: { id: user.id, email: user.email, name: user.name } });
    },

    /**
     * GET /api/users/:id
     */
    async getUser({ params, res }: RouteContext): Promise<void> {
      const user = await userService.findById(params.id);
      if (!user) return json(res, { error: 'User not found' }, 404);

      json(res, { id: user.id, email: user.email, name: user.name, avatar: user.avatar });
    },
  };
}

export function createWorkspaceHandlers() {
  return {
    /**
     * POST /api/workspaces
     * body: { name, description }
     * header: x-user-id (简化鉴权)
     */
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

    /**
     * GET /api/workspaces
     * header: x-user-id
     */
    async list({ req, res }: RouteContext): Promise<void> {
      const userId = req.headers['x-user-id'] as string;
      if (!userId) return json(res, { error: 'x-user-id header required' }, 401);

      const workspaces = await workspaceService.findByUser(userId);
      json(res, workspaces);
    },

    /**
     * GET /api/workspaces/:id
     */
    async get({ params, res }: RouteContext): Promise<void> {
      const workspace = await workspaceService.findById(params.id);
      if (!workspace) return json(res, { error: 'Workspace not found' }, 404);
      json(res, workspace);
    },

    /**
     * GET /api/workspaces/:id/members
     */
    async getMembers({ params, res }: RouteContext): Promise<void> {
      const members = await workspaceService.getMembers(params.id);
      json(res, members);
    },
  };
}
