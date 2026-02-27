/**
 * Team 编译器 — 将协作策略编译为 DAG TaskNodeConfig[]
 *
 * 职责单一：Strategy → DAG 拓扑
 *   sequential → 线性链
 *   parallel   → 扇出 + 合并节点
 *   router     → 分类器 + 条件分支（skipTargets）
 */

import {
  TeamStrategy,
  SequentialStrategy,
  ParallelStrategy,
  RouterStrategy,
  AgentConfig,
  AgentTrace,
  TaskNodeConfig,
} from '../types';
import { createAgentExecuteFn, classifyInput, TeamRunDeps } from './agent-runner';
import { Logger } from '../observability/logger';

export function compileTeam(
  strategy: TeamStrategy,
  teamInput: string,
  deps: TeamRunDeps,
): TaskNodeConfig[] {
  const log = deps.logger.child('TeamCompiler');

  log.info('Compiling team', {
    strategy: strategy.type,
    agentCount: strategy.type === 'router'
      ? Object.keys(strategy.routes).length + 1
      : strategy.agents.length,
  });

  switch (strategy.type) {
    case 'sequential':
      return compileSequential(strategy, teamInput, deps, log);
    case 'parallel':
      return compileParallel(strategy, teamInput, deps, log);
    case 'router':
      return compileRouter(strategy, teamInput, deps, log);
  }
}

// ─── Sequential: A → B → C ───

function compileSequential(
  strategy: SequentialStrategy,
  teamInput: string,
  deps: TeamRunDeps,
  log: Logger,
): TaskNodeConfig[] {
  log.debug('Sequential topology', {
    chain: strategy.agents.map(a => a.name).join(' → '),
  });

  return strategy.agents.map((agent, index) => ({
    id: nodeId(agent),
    name: agent.name,
    dependencies: index === 0 ? [] : [nodeId(strategy.agents[index - 1])],
    retryCount: agent.retryCount,
    timeoutMs: agent.timeoutMs,
    execute: createAgentExecuteFn(agent, teamInput, deps),
  }));
}

// ─── Parallel: A + B + C → merge ───

function compileParallel(
  strategy: ParallelStrategy,
  teamInput: string,
  deps: TeamRunDeps,
  log: Logger,
): TaskNodeConfig[] {
  log.debug('Parallel topology', {
    agents: strategy.agents.map(a => a.name),
    merge: strategy.merge,
  });

  const agentNodes: TaskNodeConfig[] = strategy.agents.map(agent => ({
    id: nodeId(agent),
    name: agent.name,
    dependencies: [],
    retryCount: agent.retryCount,
    timeoutMs: agent.timeoutMs,
    execute: createAgentExecuteFn(agent, teamInput, deps),
  }));

  const mergeNode: TaskNodeConfig = {
    id: '__merge',
    name: 'Merge Results',
    dependencies: agentNodes.map(n => n.id),
    execute: async (inputs) => {
      const traces = Object.values(inputs).filter(
        (v): v is AgentTrace => v != null && typeof v === 'object' && 'output' in v,
      );

      const output = strategy.merge === 'concat'
        ? traces.map(t => `[${t.role}] ${t.agentName}:\n${t.output}`).join('\n\n---\n\n')
        : JSON.stringify(
            Object.fromEntries(traces.map(t => [t.agentName, t.output])),
            null,
            2,
          );

      return {
        agentName: '__merge',
        role: 'Aggregator',
        input: '',
        output,
        tokens: 0,
        durationMs: 0,
        status: 'completed' as const,
        steps: [],
      } satisfies AgentTrace;
    },
  };

  return [...agentNodes, mergeNode];
}

// ─── Router: Classifier → one of [A, B, C] ───

function compileRouter(
  strategy: RouterStrategy,
  teamInput: string,
  deps: TeamRunDeps,
  log: Logger,
): TaskNodeConfig[] {
  const routeKeys = Object.keys(strategy.routes);

  log.debug('Router topology', {
    classifier: strategy.classifier.name,
    routes: routeKeys,
    fallback: strategy.fallback,
  });

  const classifierNode: TaskNodeConfig = {
    id: nodeId(strategy.classifier),
    name: strategy.classifier.name,
    dependencies: [],
    execute: async () => {
      const { selectedRoute, output, tokens } = await classifyInput(
        strategy.classifier,
        strategy.routes,
        teamInput,
        deps,
      );

      const skipTargets = routeKeys
        .filter(k => k !== selectedRoute)
        .map(k => nodeId(strategy.routes[k]));

      log.info('Route decision', { selectedRoute, skipCount: skipTargets.length });

      const trace: AgentTrace & { skipTargets: string[]; selectedRoute: string } = {
        agentName: strategy.classifier.name,
        role: strategy.classifier.role || 'Classifier',
        input: teamInput,
        output,
        tokens,
        durationMs: 0,
        status: 'completed',
        steps: [],
        skipTargets,
        selectedRoute,
      };

      return trace;
    },
  };

  const agentNodes: TaskNodeConfig[] = routeKeys.map(routeKey => {
    const agent = strategy.routes[routeKey];
    return {
      id: nodeId(agent),
      name: agent.name,
      dependencies: [classifierNode.id],
      retryCount: agent.retryCount,
      timeoutMs: agent.timeoutMs,
      execute: createAgentExecuteFn(agent, teamInput, deps),
    };
  });

  return [classifierNode, ...agentNodes];
}

// ─── Utility ───

function nodeId(agent: AgentConfig): string {
  return `agent__${agent.name}`;
}
