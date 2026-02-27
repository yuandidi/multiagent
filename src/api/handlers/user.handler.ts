import { RouteContext, json } from '../router';
import { userService } from '../../platform';

export function createUserHandlers() {
  return {
    /** POST /api/users/register */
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
        password: body.password,
      });

      json(res, { id: user.id, email: user.email, name: user.name }, 201);
    },

    /** POST /api/users/login */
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

    /** GET /api/users/:id */
    async getUser({ params, res }: RouteContext): Promise<void> {
      const user = await userService.findById(params.id);
      if (!user) return json(res, { error: 'User not found' }, 404);
      json(res, { id: user.id, email: user.email, name: user.name, avatar: user.avatar });
    },
  };
}
