import { RouteContext, json } from '../router';
import { executeDAG } from '../../dag/dag-executor';
import { TaskNodeConfig } from '../../types';

/**
 * DAG 相关的路由处理器
 *
 * 提供一个内置的示例 DAG 供演示，
 * 同时支持自定义节点定义（通过 POST body 传入）。
 */
export function createDAGHandlers() {
  return {
    /** POST /api/dag/run — 执行示例 DAG */
    async run({ body, res }: RouteContext): Promise<void> {
      const nodes = buildDemoDAG();
      const result = await executeDAG(nodes);

      json(res, {
        success: result.success,
        totalDurationMs: result.totalDurationMs,
        nodes: Object.fromEntries(
          Object.entries(result.nodes).map(([id, state]) => [id, {
            name: state.config.name,
            status: state.status,
            result: state.result,
            error: state.error,
            durationMs: state.durationMs,
            retries: state.retries,
          }])
        ),
      });
    },
  };
}

/**
 * 构建一个示例 DAG：模拟数据处理流水线
 *
 *   fetch-users ──┐
 *                 ├──► merge-data ──► generate-report
 *   fetch-orders ─┘
 */
function buildDemoDAG(): TaskNodeConfig[] {
  return [
    {
      id: 'fetch-users',
      name: '获取用户数据',
      dependencies: [],
      retryCount: 2,
      timeoutMs: 5000,
      execute: async () => {
        await sleep(300);
        return { users: ['Alice', 'Bob', 'Charlie'], count: 3 };
      },
    },
    {
      id: 'fetch-orders',
      name: '获取订单数据',
      dependencies: [],
      retryCount: 2,
      timeoutMs: 5000,
      execute: async () => {
        await sleep(500);
        return { orders: [{ id: 1, amount: 99 }, { id: 2, amount: 199 }], total: 298 };
      },
    },
    {
      id: 'merge-data',
      name: '合并数据',
      dependencies: ['fetch-users', 'fetch-orders'],
      execute: async (inputs) => {
        await sleep(200);
        const users = inputs['fetch-users'].users;
        const orders = inputs['fetch-orders'].orders;
        return { summary: `${users.length} users, ${orders.length} orders` };
      },
    },
    {
      id: 'generate-report',
      name: '生成报告',
      dependencies: ['merge-data'],
      execute: async (inputs) => {
        await sleep(100);
        return { report: `Report: ${inputs['merge-data'].summary}`, generatedAt: new Date().toISOString() };
      },
    },
  ];
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }
