import { RouteContext, json } from '../router';

/**
 * 创建健康检查处理器
 * 保持与其他 handler 一致的工厂函数模式
 */
export function createHealthHandlers() {
  return {
    check: async ({ res }: RouteContext): Promise<void> => {
      json(res, { status: 'ok', timestamp: Date.now() });
    },
  };
}
