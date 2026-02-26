import * as http from 'http';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface RouteContext {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  params: Record<string, string>;
  body: any;
}

type RouteHandler = (ctx: RouteContext) => Promise<void>;
type Middleware = (ctx: RouteContext, next: () => Promise<void>) => Promise<void>;

interface Route {
  method: HttpMethod;
  pattern: RegExp;
  paramNames: string[];
  handler: RouteHandler;
}

/**
 * 轻量级 HTTP 路由器
 * 基于 Node.js 原生 http 模块，不依赖 Express
 */
export class Router {
  private routes: Route[] = [];
  private middlewares: Middleware[] = [];

  use(middleware: Middleware): void {
    this.middlewares.push(middleware);
  }

  get(path: string, handler: RouteHandler): void {
    this.addRoute('GET', path, handler);
  }

  post(path: string, handler: RouteHandler): void {
    this.addRoute('POST', path, handler);
  }

  private addRoute(method: HttpMethod, path: string, handler: RouteHandler): void {
    const paramNames: string[] = [];
    // 将 /api/sessions/:id 转换为正则表达式
    const pattern = new RegExp(
      '^' + path.replace(/:(\w+)/g, (_, name) => {
        paramNames.push(name);
        return '([^/]+)';
      }) + '$'
    );
    this.routes.push({ method, pattern, paramNames, handler });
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

        // 解析请求体
        const body = await this.parseBody(req);
        const ctx: RouteContext = { req, res, params, body };

        // 执行中间件链 + 路由处理器
        const handler = matched.handler;
        await this.runMiddlewareChain(ctx, this.middlewares, handler);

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
