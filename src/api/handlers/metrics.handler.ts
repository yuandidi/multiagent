import { RouteContext, json } from '../router';
import { Container } from '../container';

export function createMetricsHandlers(container: Container) {
  const { costAnalyzer, logger } = container;

  return {
    async getMetrics({ res }: RouteContext): Promise<void> {
      const metrics = costAnalyzer.getMetrics();
      json(res, metrics);
    },

    async getLogs({ query, res }: RouteContext): Promise<void> {
      const sessionId = query?.sessionId as string | undefined;
      const entries = logger.getEntries(sessionId ? { sessionId } : undefined);
      const recent = entries.slice(-100);
      json(res, { logs: recent, total: entries.length });
    },
  };
}
