import { v4 as uuidv4 } from 'uuid';
import { Span, Trace } from '../types';

/**
 * 执行追踪器（Class — 有可变状态 traces Map）
 * 职责单一：Trace/Span 数据的生命周期管理
 * 格式化展示由 formatters.ts 负责
 */
export class ExecutionTracer {
  private traces = new Map<string, Trace>();

  startTrace(sessionId: string): string {
    const traceId = uuidv4();
    this.traces.set(traceId, {
      traceId,
      sessionId,
      spans: [],
      startTime: Date.now(),
    });
    return traceId;
  }

  startSpan(traceId: string, operationName: string, parentSpanId?: string, tags: Record<string, string | number | boolean> = {}): string {
    const trace = this.traces.get(traceId);
    if (!trace) throw new Error(`Trace 不存在: ${traceId}`);

    const spanId = uuidv4();
    const span: Span = {
      spanId,
      parentSpanId,
      operationName,
      startTime: Date.now(),
      status: 'running',
      tags,
    };

    trace.spans.push(span);
    return spanId;
  }

  endSpan(traceId: string, spanId: string, status: 'success' | 'error' = 'success', tags?: Record<string, string | number | boolean>): void {
    const trace = this.traces.get(traceId);
    if (!trace) return;

    const span = trace.spans.find(s => s.spanId === spanId);
    if (!span) return;

    span.endTime = Date.now();
    span.durationMs = span.endTime - span.startTime;
    span.status = status;
    if (tags) Object.assign(span.tags, tags);
  }

  endTrace(traceId: string): void {
    const trace = this.traces.get(traceId);
    if (trace) trace.endTime = Date.now();
  }

  getTrace(traceId: string): Trace | undefined {
    return this.traces.get(traceId);
  }
}
