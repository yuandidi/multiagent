import { EventBus } from '../event-bus';
import { Logger } from './logger';
import { ExecutionTracer } from './tracer';
import { CostAnalyzer } from './cost-analyzer';
import { LogLevel } from '../types';

/**
 * 将 Logger、Tracer、CostAnalyzer 连接到 EventBus。
 * 每个观察者只关注自己感兴趣的事件 —— 完全解耦。
 *
 * 这是 Observer Pattern 的典型实践：
 *   EventBus = Subject
 *   Logger / Tracer / CostAnalyzer = Observer
 */

const activeTraces = new Map<string, string>();

export function connectLogger(bus: EventBus, logger: Logger): void {
  bus.on('agent:start', ({ sessionId, userInput }) => {
    logger.info(`Agent 开始执行`, { userInput: userInput.slice(0, 100) }, sessionId);
  });

  bus.on('agent:thinking', ({ sessionId, stepIndex }) => {
    logger.debug(`Step ${stepIndex}: 模型推理中...`, undefined, sessionId);
  });

  bus.on('agent:model_reply', ({ sessionId, stepIndex, content, tokens }) => {
    logger.info(`Step ${stepIndex}: 模型推理完成`, {
      contentPreview: content.slice(0, 80),
      tokens: tokens ?? 0,
    }, sessionId);
  });

  bus.on('agent:tool_call', ({ sessionId, stepIndex, toolName }) => {
    logger.info(`Step ${stepIndex}: 调用工具 "${toolName}"`, undefined, sessionId);
  });

  bus.on('agent:tool_result', ({ sessionId, stepIndex, toolName, success, durationMs, error }) => {
    if (success) {
      logger.info(`Step ${stepIndex}: 工具 "${toolName}" 执行成功`, { durationMs }, sessionId);
    } else {
      logger.warn(`Step ${stepIndex}: 工具 "${toolName}" 执行失败`, { error, durationMs }, sessionId);
    }
  });

  bus.on('agent:finished', ({ sessionId, totalSteps, totalTokens, durationMs }) => {
    logger.info(`Agent 执行完成`, { totalSteps, totalTokens, durationMs }, sessionId);
  });

  bus.on('agent:error', ({ sessionId, error }) => {
    logger.error(`Agent 执行异常`, { error }, sessionId);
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
      analyzer.recordTokenUsage(sessionId, 'gemini-3-flash-preview', Math.floor(tokens * 0.7), Math.ceil(tokens * 0.3));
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
