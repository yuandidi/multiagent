import { ModelProvider, AgentExecutorConfig } from '../types';
import { GeminiProvider } from '../model/gemini.provider';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { calculatorTool, getCurrentTimeTool, randomNumberTool } from '../tool/builtin-tools';
import { PersistentMemoryStore } from '../memory/persistent.store';
import { AgentExecutor } from '../execution/agent-executor';
import { EventBus } from '../event-bus';

/**
 * 内置工具注册表
 * 所有平台内置工具在这里注册，App 通过 enabledTools 选择性启用
 */
const BUILTIN_TOOLS = new Map([
  ['calculator', calculatorTool],
  ['get_current_time', getCurrentTimeTool],
  ['random_number', randomNumberTool],
]);

interface AppConfig {
  modelProvider: string;
  modelName: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  enabledTools: string;  // JSON string: string[]
}

/**
 * AppRuntime — 将 AgentApp 的数据库配置转化为可执行的 Agent
 *
 * 职责：
 *   1. 根据 modelProvider 字段创建对应的 ModelProvider
 *   2. 根据 enabledTools 字段筛选和注册工具
 *   3. 创建绑定 conversationId 的 PersistentMemoryStore
 *   4. 组装 AgentExecutor 并返回
 */
export function createAppRuntime(config: AppConfig, eventBus: EventBus) {
  const model = resolveModelProvider(config);
  const toolRegistry = resolveToolRegistry(config);
  const toolExecutor = createToolExecutor(toolRegistry);
  const memory = new PersistentMemoryStore();

  const executorConfig: AgentExecutorConfig & { stream?: boolean } = {
    maxSteps: 10,
    systemPrompt: config.systemPrompt,
    stream: true,
  };

  const executor = new AgentExecutor(
    model,
    memory,
    toolRegistry,
    toolExecutor,
    executorConfig,
    eventBus,
  );

  return { executor, memory };
}

function resolveModelProvider(config: AppConfig): ModelProvider {
  switch (config.modelProvider) {
    case 'gemini':
      return new GeminiProvider();
    default:
      return new GeminiProvider();
  }
}

function resolveToolRegistry(config: AppConfig): DefaultToolRegistry {
  const registry = new DefaultToolRegistry();
  const enabledNames: string[] = JSON.parse(config.enabledTools || '[]');

  if (enabledNames.length === 0) {
    // 未配置工具时，注册所有内置工具
    for (const tool of BUILTIN_TOOLS.values()) {
      registry.registerTool(tool);
    }
  } else {
    for (const name of enabledNames) {
      const tool = BUILTIN_TOOLS.get(name);
      if (tool) registry.registerTool(tool);
    }
  }

  return registry;
}
