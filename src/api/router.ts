import * as http from 'http';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface RouteContext {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  params: Record<string, string>;
  query: Record<string, string>;
  body: any;
}

type RouteHandler = (ctx: RouteContext) => Promise<void>;
type Middleware = (ctx: RouteContext, next: () => Promise<void>) => Promise<void>;

interface Route {
  method: HttpMethod;
  pattern: RegExp;
  paramNames: string[];
  handler: RouteHandler;
  skipMiddleware?: boolean;
}

/**
 * 轻量级 HTTP 路由器
 * 基于 Node.js 原生 http 模块，不依赖 Express
 */
export class Router {
  private routes: Route[] = [];
  private middlewares: Middleware[] = [];
  private globalMiddlewares: Middleware[] = [];

  /** 全局中间件 — 对所有路由生效（包括 skipMiddleware 的路由） */
  useGlobal(middleware: Middleware): void {
    this.globalMiddlewares.push(middleware);
  }

  /** 路由中间件 — 仅对未标记 skipMiddleware 的路由生效 */
  use(middleware: Middleware): void {
    this.middlewares.push(middleware);
  }

  get(path: string, handler: RouteHandler, options?: { skipMiddleware?: boolean }): void {
    this.addRoute('GET', path, handler, options?.skipMiddleware);
  }

  post(path: string, handler: RouteHandler, options?: { skipMiddleware?: boolean }): void {
    this.addRoute('POST', path, handler, options?.skipMiddleware);
  }

  put(path: string, handler: RouteHandler, options?: { skipMiddleware?: boolean }): void {
    this.addRoute('PUT', path, handler, options?.skipMiddleware);
  }

  delete(path: string, handler: RouteHandler, options?: { skipMiddleware?: boolean }): void {
    this.addRoute('DELETE', path, handler, options?.skipMiddleware);
  }

  private addRoute(method: HttpMethod, path: string, handler: RouteHandler, skipMiddleware?: boolean): void {
    const paramNames: string[] = [];
    const pattern = new RegExp(
      '^' + path.replace(/:(\w+)/g, (_, name) => {
        paramNames.push(name);
        return '([^/]+)';
      }) + '$'
    );
    this.routes.push({ method, pattern, paramNames, handler, skipMiddleware });
  }

  /**
   * 创建 HTTP 请求处理函数
   */
  handler(): (req: http.IncomingMessage, res: http.ServerResponse) => void {
    return async (req, res) => {
      try {
        const url = new URL(req.url || '/', `http://${req.headers.host}`);
        const method = (req.method || 'GET').toUpperCase() as HttpMethod;

        // 匹配路由
        let matched: Route | undefined;
        let params: Record<string, string> = {};

        for (const route of this.routes) {
          if (route.method !== method) continue;
          const match = url.pathname.match(route.pattern);
          if (match) {
            matched = route;
            route.paramNames.forEach((name, i) => {
              params[name] = match[i + 1];
            });
            break;
          }
        }

        if (!matched) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not Found' }));
          return;
        }

        // 解析 query string
        const query: Record<string, string> = {};
        url.searchParams.forEach((value, key) => { query[key] = value; });

        // 解析请求体
        const body = await this.parseBody(req);
        const ctx: RouteContext = { req, res, params, query, body };

        const routeHandler = matched.handler;
        const chain = matched.skipMiddleware
          ? [...this.globalMiddlewares]
          : [...this.globalMiddlewares, ...this.middlewares];

        await this.runMiddlewareChain(ctx, chain, routeHandler);

      } catch (error: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    };
  }

  private async runMiddlewareChain(ctx: RouteContext, middlewares: Middleware[], handler: RouteHandler): Promise<void> {
    let index = 0;

    const next = async (): Promise<void> => {
      if (index < middlewares.length) {
        const mw = middlewares[index++];
        await mw(ctx, next);
      } else {
        await handler(ctx);
      }
    };

    await next();
  }

  private parseBody(req: http.IncomingMessage): Promise<any> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        if (!raw) return resolve(undefined);
        try { resolve(JSON.parse(raw)); }
        catch { resolve(raw); }
      });
    });
  }
}

// ========== 响应工具函数 ==========

export function json(res: http.ServerResponse, data: any, status: number = 200): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}
