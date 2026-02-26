import { Permission } from '../types';
import { createRequestGate } from '../control/request-gate';
import { RouteContext } from './router';

/**
 * 认证中间件工厂
 * 从请求头 Authorization: Bearer <api-key> 中提取 Key，
 * 通过 RequestGate 执行三重校验
 */
export function createAuthMiddleware(gate: ReturnType<typeof createRequestGate>, requiredPermissions: Permission[]) {
  return async (ctx: RouteContext, next: () => Promise<void>): Promise<void> => {
    const authHeader = ctx.req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      ctx.res.writeHead(401, { 'Content-Type': 'application/json' });
      ctx.res.end(JSON.stringify({ error: '缺少 Authorization 请求头 (Bearer <api-key>)' }));
      return;
    }

    const apiKey = authHeader.slice(7);
    const result = gate.check(apiKey, requiredPermissions);

    if (!result.allowed) {
      const status = result.reason?.includes('权限') ? 403
                   : result.reason?.includes('超限') || result.reason?.includes('预算') ? 429
                   : 401;
      ctx.res.writeHead(status, { 'Content-Type': 'application/json' });
      ctx.res.end(JSON.stringify({ error: result.reason }));
      return;
    }

    gate.consume(apiKey);
    await next();
  };
}
