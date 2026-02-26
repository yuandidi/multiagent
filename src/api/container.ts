import { Permission } from '../types';
import { MockProvider } from '../model/mock.provider';
import { InMemoryStore } from '../memory/in-memory.store';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { calculatorTool, getCurrentTimeTool, randomNumberTool } from '../tool/builtin-tools';
import { APIKeyManager } from '../control/api-key-manager';
import { RateLimiter } from '../control/rate-limiter';
import { BudgetController } from '../control/budget-controller';
import { createRequestGate } from '../control/request-gate';

/**
 * 依赖注入容器
 * 职责单一：创建和装配所有模块实例，提供给上层使用
 */
export interface Container {
  model: MockProvider;
  memory: InMemoryStore;
  toolRegistry: DefaultToolRegistry;
  toolExecutor: ReturnType<typeof createToolExecutor>;
  gate: ReturnType<typeof createRequestGate>;
}

export function createContainer(): Container {
  // 模型层
  const model = new MockProvider();
  model.presetToolCalls = [
    [{ id: 'call_001', type: 'function', function: { name: 'calculator', arguments: '{"expression": "42 * 3"}' } }]
  ];
  model.presetResponses = ['根据计算器，42 × 3 = 126。'];

  // 记忆层
  const memory = new InMemoryStore();

  // 工具层
  const toolRegistry = new DefaultToolRegistry();
  toolRegistry.registerTool(calculatorTool);
  toolRegistry.registerTool(getCurrentTimeTool);
  toolRegistry.registerTool(randomNumberTool);
  const toolExecutor = createToolExecutor(toolRegistry);

  // 控制平面
  const keyManager = new APIKeyManager();
  const rateLimiter = new RateLimiter();
  const budgetController = new BudgetController();
  const gate = createRequestGate(keyManager, rateLimiter, budgetController);

  // 注册默认测试 Key
  keyManager.register({
    key: 'test-key-001', userId: 'dev',
    permissions: [Permission.MODEL_ACCESS, Permission.TOOL_ACCESS, Permission.DAG_ACCESS],
    rateLimit: 60, budgetLimitUsd: 10,
    createdAt: Date.now(), enabled: true,
  });
  rateLimiter.init('dev', 60);
  budgetController.init('dev', 10);

  return { model, memory, toolRegistry, toolExecutor, gate };
}
