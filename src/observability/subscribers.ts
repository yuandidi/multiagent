import { EventBus } from '../event-bus';
import { Logger } from './logger';
import { ExecutionTracer } from './tracer';
import { CostAnalyzer } from './cost-analyzer';

/**
 * 将 Logger、Tracer、CostAnalyzer 连接到 EventBus。
 * 每个观察者只关注自己感兴趣的事件 —— 完全解耦。
 *
 * Observer Pattern：
 *   EventBus = Subject
 *   Logger / Tracer / CostAnalyzer = Observer
 */

const activeTraces = new Map<string, string>();

export function connectLogger(bus: EventBus, logger: Logger): void {
  const log = logger.child('Agent');

  bus.on('agent:start', ({ sessionId, userInput }) => {
    log.info('Agent started', { sessionId, userInput: userInput.slice(0, 100) });
  });

  bus.on('agent:thinking', ({ sessionId, stepIndex }) => {
    log.debug(`Step ${stepIndex}: thinking`, { sessionId });
  });

  bus.on('agent:model_reply', ({ sessionId, stepIndex, content, tokens }) => {
    log.info(`Step ${stepIndex}: model replied`, {
      sessionId,
      contentLength: content.length,
      tokens: tokens ?? 0,
    });
  });

  bus.on('agent:tool_call', ({ sessionId, stepIndex, toolName, args }) => {
    log.info(`Step ${stepIndex}: calling tool "${toolName}"`, { sessionId, args });
  });

  bus.on('agent:tool_result', ({ sessionId, stepIndex, toolName, success, durationMs, error }) => {
    if (success) {
      log.info(`Step ${stepIndex}: tool "${toolName}" succeeded`, { sessionId, durationMs });
    } else {
      log.warn(`Step ${stepIndex}: tool "${toolName}" failed`, { sessionId, error, durationMs });
    }
  });

  bus.on('agent:finished', ({ sessionId, totalSteps, totalTokens, durationMs }) => {
    log.info('Agent finished', { sessionId, totalSteps, totalTokens, durationMs });
  });

  bus.on('agent:error', ({ sessionId, error }) => {
    log.error('Agent error', { sessionId, error });
  });
}

export function connectTracer(bus: EventBus, tracer: ExecutionTracer): void {
  bus.on('agent:start', ({ sessionId }) => {
    const traceId = tracer.startTrace(sessionId);
    activeTraces.set(sessionId, traceId);
  });

  bus.on('agent:thinking', ({ sessionId, stepIndex }) => {
    const traceId = activeTraces.get(sessionId);
    if (traceId) {
      tracer.startSpan(traceId, `thinking-${stepIndex}`, undefined, { step: stepIndex });
    }
  });

  bus.on('agent:model_reply', ({ sessionId, stepIndex, tokens }) => {
    const traceId = activeTraces.get(sessionId);
    if (traceId) {
      const spans = tracer.getTrace(traceId)?.spans || [];
      const span = spans.find(s => s.operationName === `thinking-${stepIndex}`);
      if (span) {
        tracer.endSpan(traceId, span.spanId, 'success', { tokens: tokens ?? 0 });
      }
    }
  });

  bus.on('agent:tool_call', ({ sessionId, stepIndex, toolName }) => {
    const traceId = activeTraces.get(sessionId);
    if (traceId) {
      tracer.startSpan(traceId, `tool-${toolName}-${stepIndex}`, undefined, { tool: toolName, step: stepIndex });
    }
  });

  bus.on('agent:tool_result', ({ sessionId, stepIndex, toolName, success }) => {
    const traceId = activeTraces.get(sessionId);
    if (traceId) {
      const spans = tracer.getTrace(traceId)?.spans || [];
      const span = spans.find(s => s.operationName === `tool-${toolName}-${stepIndex}`);
      if (span) {
        tracer.endSpan(traceId, span.spanId, success ? 'success' : 'error');
      }
    }
  });

  bus.on('agent:finished', ({ sessionId }) => {
    const traceId = activeTraces.get(sessionId);
    if (traceId) {
      tracer.endTrace(traceId);
      activeTraces.delete(sessionId);
    }
  });
}

export function connectCostAnalyzer(bus: EventBus, analyzer: CostAnalyzer): void {
  bus.on('agent:model_reply', ({ sessionId, tokens }) => {
    if (tokens) {
      const model = process.env.DASHSCOPE_MODEL || 'qwen-plus';
      analyzer.recordTokenUsage(sessionId, model, Math.floor(tokens * 0.7), Math.ceil(tokens * 0.3));
    }
    analyzer.recordStep();
  });

  bus.on('agent:tool_call', ({ toolName }) => {
    analyzer.recordToolCall(toolName);
  });

  bus.on('agent:tool_result', ({ success }) => {
    if (!success) analyzer.recordError();
  });
}
