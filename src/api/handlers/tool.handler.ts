import { RouteContext, json } from '../router';
import { DefaultToolRegistry } from '../../tool/registry';

interface ToolHandlerDeps {
  toolRegistry: DefaultToolRegistry;
}

export function createToolHandlers(deps: ToolHandlerDeps) {
  const { toolRegistry } = deps;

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
