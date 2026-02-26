import { RouteContext, json } from '../router';
import { Container } from '../container';

/**
 * 工具相关的路由处理器
 */
export function createToolHandlers(container: Container) {
  const { toolRegistry } = container;

  return {
    /** GET /api/tools — 查看已注册工具列表 */
    async list({ res }: RouteContext): Promise<void> {
      const tools = toolRegistry.getAllTools().map(t => ({
        name: t.name,
        description: t.description,
      }));
      json(res, { tools, count: tools.length });
    },
  };
}
