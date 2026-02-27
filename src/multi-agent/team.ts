/**
 * Team — Multi-Agent 协作的顶层 API
 *
 * defineTeam() 返回一个 Team 对象：
 *   - 持有协作配置（不可变）
 *   - run() 方法每次调用创建全新的执行环境
 *
 * 内部流程：compile → executeDAG → collect traces → 输出
 */

import {
  TeamConfig,
  TeamStrategy,
  TeamExecutionResult,
  AgentTrace,
  TaskStatus,
  RouterStrategy,
} from '../types';
import { compileTeam } from './team-compiler';
import { TeamRunDeps } from './agent-runner';
import { executeDAG } from '../dag/dag-executor';
import { Logger } from '../observability/logger';

export interface Team {
  readonly name: string;
  readonly strategy: TeamStrategy;
  run(input: string, deps: TeamRunDeps): Promise<TeamExecutionResult>;
}

export function defineTeam(config: TeamConfig): Team {
  return {
    name: config.name,
    strategy: config.strategy,

    async run(input: string, deps: TeamRunDeps): Promise<TeamExecutionResult> {
      const log = deps.logger?.child(`Team:${config.name}`) ?? new Logger().child(`Team:${config.name}`);
      const start = Date.now();

      log.info('Team execution started', {
        strategy: config.strategy.type,
        inputLength: input.length,
      });

      const teamDeps: TeamRunDeps = { ...deps, logger: log };
      const taskNodes = compileTeam(config.strategy, input, teamDeps);
      const dagResult = await executeDAG(taskNodes, log);

      const agentTraces = collectTraces(dagResult.nodes);
      const output = extractFinalOutput(config.strategy, agentTraces);
      const routeDecision = extractRouteDecision(config.strategy, agentTraces);
      const totalTokens = agentTraces.reduce((sum, t) => sum + t.tokens, 0);

      const result: TeamExecutionResult = {
        success: dagResult.success,
        output,
        agentTraces,
        routeDecision,
        totalTokens,
        totalDurationMs: Date.now() - start,
        strategy: config.strategy.type,
      };

      log.info('Team execution completed', {
        success: result.success,
        totalTokens: result.totalTokens,
        totalDurationMs: result.totalDurationMs,
        agentCount: agentTraces.length,
        completedAgents: agentTraces.filter(t => t.status === 'completed').length,
      });

      return result;
    },
  };
}

// ─── Result Collection ───

function collectTraces(
  nodes: Record<string, { result?: unknown; status: TaskStatus }>,
): AgentTrace[] {
  const traces: AgentTrace[] = [];

  for (const state of Object.values(nodes)) {
    if (isAgentTrace(state.result)) {
      if (state.status === TaskStatus.SKIPPED) {
        state.result.status = 'skipped';
      }
      traces.push(state.result);
    }
  }

  return traces;
}

function extractFinalOutput(strategy: TeamStrategy, traces: AgentTrace[]): string {
  const completed = traces.filter(t => t.status === 'completed');

  switch (strategy.type) {
    case 'sequential': {
      const lastAgent = strategy.agents[strategy.agents.length - 1];
      return completed.find(t => t.agentName === lastAgent.name)?.output || '';
    }
    case 'parallel': {
      return completed.find(t => t.agentName === '__merge')?.output || '';
    }
    case 'router': {
      const specialist = completed.find(
        t => t.agentName !== strategy.classifier.name && t.agentName !== '__merge',
      );
      return specialist?.output || '';
    }
  }
}

function extractRouteDecision(
  strategy: TeamStrategy,
  traces: AgentTrace[],
): TeamExecutionResult['routeDecision'] {
  if (strategy.type !== 'router') return undefined;

  const classifierTrace = traces.find(
    t => t.agentName === (strategy as RouterStrategy).classifier.name,
  );

  if (!classifierTrace) return undefined;

  const selectedRoute = (classifierTrace as unknown as { selectedRoute?: string }).selectedRoute;

  return {
    classifier: classifierTrace.agentName,
    selectedRoute: selectedRoute || 'unknown',
    reason: classifierTrace.output,
  };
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
