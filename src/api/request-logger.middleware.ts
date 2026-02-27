import { v4 as uuidv4 } from 'uuid';
import { Logger } from '../observability/logger';
import { RouteContext } from './router';

/**
 * HTTP 请求日志中间件
 *
 * 职责：
 *   1. 为每个请求生成 traceId（或从 x-trace-id header 继承）
 *   2. 记录请求入口（method + path + 关键参数）
 *   3. 记录请求出口（statusCode + 耗时）
 *   4. 将 traceId 挂在 req headers 上供下游使用
 */
export function createRequestLogger(logger: Logger) {
  const log = logger.child('HTTP');

  return async (ctx: RouteContext, next: () => Promise<void>): Promise<void> => {
    const traceId = (ctx.req.headers['x-trace-id'] as string) || uuidv4().slice(0, 8);
    const method = ctx.req.method || 'GET';
    const url = ctx.req.url || '/';
    const start = Date.now();

    (ctx.req as any).__traceId = traceId;

    ctx.res.setHeader('x-trace-id', traceId);

    log.info(`→ ${method} ${url}`, { traceId });

    try {
      await next();
    } catch (err) {
      const durationMs = Date.now() - start;
      log.error(`✗ ${method} ${url} 500`, {
        traceId,
        durationMs,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }

    const durationMs = Date.now() - start;
    const status = ctx.res.statusCode || 200;

    if (status >= 400) {
      log.warn(`← ${method} ${url} ${status}`, { traceId, durationMs });
    } else {
      log.info(`← ${method} ${url} ${status}`, { traceId, durationMs });
    }
  };
}

/** 从 request 对象上提取 traceId（由 requestLogger 中间件设置） */
export function getTraceId(ctx: RouteContext): string | undefined {
  return (ctx.req as any).__traceId;
}
