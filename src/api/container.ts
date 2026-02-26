import { Permission, LogLevel, ModelProvider } from '../types';
import { MockProvider } from '../model/mock.provider';
import { InMemoryStore } from '../memory/in-memory.store';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { calculatorTool, getCurrentTimeTool, randomNumberTool } from '../tool/builtin-tools';
import { APIKeyManager } from '../control/api-key-manager';
import { RateLimiter } from '../control/rate-limiter';
import { BudgetController } from '../control/budget-controller';
import { createRequestGate } from '../control/request-gate';
import { EventBus } from '../event-bus';
import { Logger } from '../observability/logger';
import { ExecutionTracer } from '../observability/tracer';
import { CostAnalyzer } from '../observability/cost-analyzer';
import { connectLogger, connectTracer, connectCostAnalyzer } from '../observability/subscribers';

export interface Container {
  model: ModelProvider;
  memory: InMemoryStore;
  toolRegistry: DefaultToolRegistry;
  toolExecutor: ReturnType<typeof createToolExecutor>;
  gate: ReturnType<typeof createRequestGate>;
  eventBus: EventBus;
  logger: Logger;
  tracer: ExecutionTracer;
  costAnalyzer: CostAnalyzer;
}

export interface ContainerOptions {
  modelProvider?: ModelProvider;
  logLevel?: LogLevel;
}

export function createContainer(options: ContainerOptions = {}): Container {
  // 事件总线 — 系统的神经中枢
  const eventBus = new EventBus();

  // 观测层
  const logger = new Logger(options.logLevel ?? LogLevel.DEBUG);
  const tracer = new ExecutionTracer();
  const costAnalyzer = new CostAnalyzer();

  // 把观察者接入事件总线
  connectLogger(eventBus, logger);
  connectTracer(eventBus, tracer);
  connectCostAnalyzer(eventBus, costAnalyzer);

  // 模型层（可通过选项注入真实 Provider）
  const model: ModelProvider = options.modelProvider ?? createDefaultMockProvider();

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

  keyManager.register({
    key: 'test-key-001', userId: 'dev',
    permissions: [Permission.MODEL_ACCESS, Permission.TOOL_ACCESS, Permission.DAG_ACCESS],
    rateLimit: 60, budgetLimitUsd: 10,
    createdAt: Date.now(), enabled: true,
  });
  rateLimiter.init('dev', 60);
  budgetController.init('dev', 10);

  return { model, memory, toolRegistry, toolExecutor, gate, eventBus, logger, tracer, costAnalyzer };
}

function createDefaultMockProvider(): MockProvider {
  const mock = new MockProvider();
  mock.presetToolCalls = [
    [{ id: 'call_001', type: 'function', function: { name: 'calculator', arguments: '{"expression": "42 * 3"}' } }]
  ];
  mock.presetResponses = ['根据计算器，42 × 3 = 126。'];
  return mock;
}
