/**
 * 协作策略构造器
 *
 * 三种模式，覆盖多 Agent 协作的核心拓扑：
 *   sequential — 流水线：A → B → C
 *   parallel   — 并行扇出：A + B + C → 合并
 *   router     — 意图路由：分类器 → 专家 Agent
 */

import {
  AgentConfig,
  SequentialStrategy,
  ParallelStrategy,
  RouterStrategy,
} from '../types';

export function sequential(...agents: AgentConfig[]): SequentialStrategy {
  if (agents.length < 2) throw new Error('Sequential strategy requires at least 2 agents');
  validateUniqueNames(agents);
  return { type: 'sequential', agents };
}

export function parallel(
  agents: AgentConfig[],
  merge: 'concat' | 'object' = 'object',
): ParallelStrategy {
  if (agents.length < 2) throw new Error('Parallel strategy requires at least 2 agents');
  validateUniqueNames(agents);
  return { type: 'parallel', agents, merge };
}

export function router(
  classifier: AgentConfig,
  routes: Record<string, AgentConfig>,
  fallback?: string,
): RouterStrategy {
  const keys = Object.keys(routes);
  if (keys.length === 0) throw new Error('Router strategy requires at least 1 route');

  const allAgents = [classifier, ...Object.values(routes)];
  validateUniqueNames(allAgents);

  return {
    type: 'router',
    classifier,
    routes,
    fallback: fallback || keys[0],
  };
}

function validateUniqueNames(agents: AgentConfig[]): void {
  const seen = new Set<string>();
  for (const agent of agents) {
    if (seen.has(agent.name)) {
      throw new Error(`Duplicate agent name in team: "${agent.name}"`);
    }
    seen.add(agent.name);
  }
}
