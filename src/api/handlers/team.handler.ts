/**
 * Multi-Agent Team API 端点
 *
 * POST /api/team/run — 直接运行一个 Team 定义
 *   body: { agents, strategy, input }
 */

import { RouteContext, json } from '../router';
import { AgentConfig, TeamStrategy } from '../../types';
import { defineAgent, defineTeam, sequential, parallel, router } from '../../multi-agent';
import { ModelProvider } from '../../types';
import { Logger } from '../../observability/logger';
import { EventBus } from '../../event-bus';

interface TeamHandlerDeps {
  model: ModelProvider;
  logger: Logger;
  eventBus: EventBus;
}

export function createTeamHandlers(deps: TeamHandlerDeps) {
  const log = deps.logger.child('TeamAPI');

  return {
    /**
     * POST /api/team/run
     *
     * body: {
     *   name: string,
     *   strategy: {
     *     type: 'sequential' | 'parallel' | 'router',
     *     agents?: AgentConfig[],         // for sequential/parallel
     *     merge?: 'concat' | 'object',    // for parallel
     *     classifier?: AgentConfig,       // for router
     *     routes?: Record<string, AgentConfig>, // for router
     *   },
     *   input: string,
     * }
     */
    async run({ body, res }: RouteContext): Promise<void> {
      const { name, strategy: strategyDef, input } = body || {};

      if (!strategyDef?.type || !input) {
        return json(res, { error: 'strategy (with type) and input are required' }, 400);
      }

      log.info('Team run requested', { name, strategy: strategyDef.type });

      try {
        const strategy = buildStrategy(strategyDef);
        const team = defineTeam({ name: name || 'ad-hoc-team', strategy });
        const result = await team.run(input, {
          model: deps.model,
          logger: deps.logger,
          eventBus: deps.eventBus,
        });

        json(res, result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('Team execution failed', { error: msg });
        json(res, { error: msg }, 500);
      }
    },
  };
}

function buildStrategy(def: Record<string, unknown>): TeamStrategy {
  const agents = (def.agents as AgentConfig[] | undefined)?.map(a => defineAgent(a)) || [];

  switch (def.type) {
    case 'sequential':
      return sequential(...agents);

    case 'parallel':
      return parallel(agents, (def.merge as 'concat' | 'object') || 'object');

    case 'router': {
      const classifier = defineAgent(def.classifier as AgentConfig);
      const routesDef = def.routes as Record<string, AgentConfig>;
      const routes: Record<string, AgentConfig> = {};
      for (const [key, agentDef] of Object.entries(routesDef)) {
        routes[key] = defineAgent(agentDef);
      }
      return router(classifier, routes, def.fallback as string | undefined);
    }

    default:
      throw new Error(`Unknown strategy type: ${def.type}`);
  }
}
