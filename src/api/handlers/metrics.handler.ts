import { RouteContext, json } from '../router';
import { Logger } from '../../observability/logger';
import { CostAnalyzer } from '../../observability/cost-analyzer';
import { LogLevel } from '../../types';

interface MetricsHandlerDeps {
  costAnalyzer: CostAnalyzer;
  logger: Logger;
}

export function createMetricsHandlers(deps: MetricsHandlerDeps) {
  const { costAnalyzer, logger } = deps;

  return {
    async getMetrics({ res }: RouteContext): Promise<void> {
      const metrics = costAnalyzer.getMetrics();
      json(res, metrics);
    },

    /**
     * GET /api/logs
     *
     * Query params:
     *   level     — 最低日志级别（DEBUG/INFO/WARN/ERROR）
     *   tag       — 模块标签过滤（如 Gemini、Agent、HTTP）
     *   sessionId — 会话 ID 过滤
     *   traceId   — 请求追踪 ID 过滤
     *   limit     — 返回条数（默认 200）
     */
    async getLogs({ query, res }: RouteContext): Promise<void> {
      const level = query?.level as LogLevel | undefined;
      const tag = query?.tag;
      const sessionId = query?.sessionId;
      const traceId = query?.traceId;
      const limit = query?.limit ? parseInt(query.limit, 10) : 200;

      const entries = logger.getEntries({
        level,
        tag,
        sessionId,
        traceId,
        limit,
      });

      json(res, {
        logs: entries,
        count: entries.length,
        filters: { level, tag, sessionId, traceId, limit },
      });
    },
  };
}
