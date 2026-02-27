import * as dotenv from 'dotenv';
dotenv.config();

import { Permission, LogLevel, ModelProvider } from '../types';
import { GeminiProvider } from '../model/gemini.provider';
import { OpenAICompatibleProvider } from '../model/openai-compatible.provider';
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
import { GeminiEmbeddingProvider, InMemoryVectorStore, RecursiveTextSplitter, createKnowledgeService, KnowledgeService } from '../knowledge';
import { createWorkflowService, WorkflowService } from '../workflow';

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
  knowledgeService: KnowledgeService;
  workflowService: WorkflowService;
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

  const model: ModelProvider = options.modelProvider ?? createModelProvider(logger);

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

  // 知识库 (RAG)
  const embeddingProvider = new GeminiEmbeddingProvider({ logger });
  const vectorStore = new InMemoryVectorStore(logger);
  const textSplitter = new RecursiveTextSplitter();
  const knowledgeService = createKnowledgeService({
    embedding: embeddingProvider,
    vectorStore,
    textSplitter,
    logger,
  });

  // 工作流引擎（注入已有的 ModelProvider，避免每次执行都创建新实例）
  const workflowService = createWorkflowService({ model, logger });

  return { model, memory, toolRegistry, toolExecutor, gate, eventBus, logger, tracer, costAnalyzer, knowledgeService, workflowService };
}

function createModelProvider(logger: Logger): ModelProvider {
  const provider = process.env.MODEL_PROVIDER || 'gemini';

  switch (provider) {
    case 'dashscope': {
      const apiKey = process.env.DASHSCOPE_API_KEY;
      if (!apiKey) throw new Error('缺少 DASHSCOPE_API_KEY');
      return new OpenAICompatibleProvider({
        apiKey,
        baseUrl: process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        defaultModel: process.env.DASHSCOPE_MODEL || 'qwen-plus',
        providerName: 'dashscope',
        logger,
      });
    }
    case 'custom': {
      const apiKey = process.env.CUSTOM_API_KEY;
      if (!apiKey) throw new Error('缺少 CUSTOM_API_KEY');
      const baseUrl = process.env.CUSTOM_BASE_URL;
      if (!baseUrl) throw new Error('缺少 CUSTOM_BASE_URL');
      return new OpenAICompatibleProvider({
        apiKey,
        baseUrl,
        defaultModel: process.env.CUSTOM_MODEL || 'gpt-4o',
        providerName: process.env.CUSTOM_PROVIDER_NAME || 'custom',
        logger,
      });
    }
    case 'gemini':
    default:
      return new GeminiProvider(undefined, logger);
  }
}
