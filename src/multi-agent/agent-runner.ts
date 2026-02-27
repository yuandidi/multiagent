/**
 * Agent 运行适配器
 *
 * 职责：将 AgentConfig（蓝图）转化为 DAG 可执行的 execute 函数
 *   - 每次执行创建独立的 Memory / ToolRegistry（隔离性）
 *   - 将上游 Agent 的输出格式化为当前 Agent 的输入
 *   - 输出标准化的 AgentTrace
 */

import { AgentConfig, AgentTrace, AgentState, ModelProvider } from '../types';
import { AgentExecutor } from '../execution/agent-executor';
import { InMemoryStore } from '../memory/in-memory.store';
import { DefaultToolRegistry } from '../tool/registry';
import { createToolExecutor } from '../tool/executor';
import { Logger } from '../observability/logger';
import { EventBus } from '../event-bus';

export interface TeamRunDeps {
  model: ModelProvider;
  logger: Logger;
  eventBus?: EventBus;
}

/**
 * 创建单个 Agent 的 DAG execute 函数
 *
 * 闭包捕获 teamInput（原始用户输入），
 * 运行时从 dagInputs 中提取上游 Agent 的输出
 */
export function createAgentExecuteFn(
  agent: AgentConfig,
  teamInput: string,
  deps: TeamRunDeps,
): (dagInputs: Record<string, unknown>) => Promise<AgentTrace> {
  const log = deps.logger.child(agent.name);

  return async (dagInputs) => {
    const start = Date.now();
    const userMessage = buildUserMessage(dagInputs, teamInput);

    log.info('Agent started', { role: agent.role, inputLength: userMessage.length });

    const memory = new InMemoryStore();
    const toolRegistry = new DefaultToolRegistry();
    agent.tools?.forEach(t => toolRegistry.registerTool(t));

    const executor = new AgentExecutor(
      deps.model,
      memory,
      toolRegistry,
      createToolExecutor(toolRegistry),
      {
        maxSteps: agent.maxSteps || 10,
        systemPrompt: agent.systemPrompt,
        modelName: agent.modelName,
      },
      deps.eventBus,
    );

    const sessionId = `team-${agent.name}-${Date.now()}`;

    try {
      const result = await executor.run(sessionId, userMessage);

      const trace: AgentTrace = {
        agentName: agent.name,
        role: agent.role || agent.name,
        input: userMessage,
        output: result.finalAnswer,
        tokens: result.totalTokens,
        durationMs: Date.now() - start,
        status: result.finalState === AgentState.FINISHED ? 'completed' : 'failed',
        steps: result.steps,
      };

      log.info('Agent completed', {
        tokens: trace.tokens,
        durationMs: trace.durationMs,
        status: trace.status,
        outputLength: trace.output.length,
      });

      return trace;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      log.error('Agent failed', { error, durationMs: Date.now() - start });

      return {
        agentName: agent.name,
        role: agent.role || agent.name,
        input: userMessage,
        output: '',
        tokens: 0,
        durationMs: Date.now() - start,
        status: 'failed' as const,
        error,
        steps: [],
      };
    }
  };
}

/**
 * 路由器分类：单次 LLM 调用完成意图识别
 *
 * 不使用 AgentExecutor（分类不需要多步推理 / 工具调用），
 * 直接 model.generate() 更快更可控
 */
export async function classifyInput(
  classifier: AgentConfig,
  routes: Record<string, AgentConfig>,
  input: string,
  deps: TeamRunDeps,
): Promise<{ selectedRoute: string; output: string; tokens: number }> {
  const log = deps.logger.child(classifier.name);
  const routeKeys = Object.keys(routes);

  const routeDescriptions = routeKeys.map(key => {
    const agent = routes[key];
    return `- "${key}": ${agent.role}${agent.systemPrompt ? ` — ${agent.systemPrompt.slice(0, 80)}` : ''}`;
  });

  const systemPrompt = [
    classifier.systemPrompt,
    '',
    '## 可选路由及其职责描述:',
    ...routeDescriptions,
    '',
    '## 规则:',
    '1. 分析用户消息的核心意图，与上述每个路由的职责描述进行匹配',
    '2. 选择职责最匹配的路由',
    '3. 仅输出路由名称（引号内的部分），不要输出任何其他内容',
  ].join('\n');

  const start = Date.now();
  const result = await deps.model.generate({
    model: classifier.modelName || 'gemini-2.5-flash',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: input },
    ],
    temperature: 0,
  });

  const output = result.message.content.trim();
  const selectedRoute =
    routeKeys.find(k => output === k) ||
    routeKeys.find(k => output.includes(k)) ||
    routeKeys[0];

  log.info('Classification completed', {
    selectedRoute,
    rawOutput: output,
    tokens: result.usage?.totalTokens,
    durationMs: Date.now() - start,
  });

  return {
    selectedRoute,
    output,
    tokens: result.usage?.totalTokens || 0,
  };
}

// ─── Internal Utilities ───

/**
 * 将上游 Agent 输出 + 原始任务组装为当前 Agent 的用户消息
 *
 * 第一个 Agent：直接收到 teamInput
 * 后续 Agent：收到 teamInput + 上游输出（带角色标签）
 */
function buildUserMessage(
  dagInputs: Record<string, unknown>,
  teamInput: string,
): string {
  const upstreamTraces = Object.values(dagInputs)
    .filter(isAgentTrace)
    .filter(t => t.agentName !== '__merge' && t.status === 'completed');

  if (upstreamTraces.length === 0) {
    return teamInput;
  }

  const context = upstreamTraces
    .map(t => `[${t.role}] ${t.agentName}:\n${t.output}`)
    .join('\n\n---\n\n');

  return `任务: ${teamInput}\n\n以下是其他协作者的工作成果:\n\n${context}\n\n请基于以上内容完成你的工作。`;
}

function isAgentTrace(value: unknown): value is AgentTrace {
  return (
    value != null &&
    typeof value === 'object' &&
    'agentName' in value &&
    'output' in value &&
    'status' in value
  );
}
