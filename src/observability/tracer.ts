import { v4 as uuidv4 } from 'uuid';
import { Span, Trace } from '../types';

/**
 * 执行追踪器
 * 记录 Agent 每一次操作的耗时和状态，构建调用树。
 * 类似 OpenTelemetry 的 Trace/Span 模型。
 */
export class ExecutionTracer {
  private traces = new Map<string, Trace>();

  /**
   * 开始一个新的 Trace（对应一次完整的 Agent 执行）
   */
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

  /**
   * 在指定 Trace 下开始一个 Span（对应一次具体的操作）
   */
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

  /**
   * 结束指定的 Span
   */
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

  /**
   * 结束整个 Trace
   */
  endTrace(traceId: string): void {
    const trace = this.traces.get(traceId);
    if (trace) trace.endTime = Date.now();
  }

  getTrace(traceId: string): Trace | undefined {
    return this.traces.get(traceId);
  }

  /**
   * 将 Trace 格式化为可视化的调用树（供终端打印）
   */
  formatTrace(traceId: string): string {
    const trace = this.traces.get(traceId);
    if (!trace) return '[Trace 不存在]';

    const lines: string[] = [];
    lines.push(`Trace: ${trace.traceId} | Session: ${trace.sessionId}`);
    lines.push(`Duration: ${(trace.endTime || Date.now()) - trace.startTime}ms`);
    lines.push('');

    // 按开始时间排序
    const sorted = [...trace.spans].sort((a, b) => a.startTime - b.startTime);
    for (const span of sorted) {
      const indent = span.parentSpanId ? '  └─ ' : '├─ ';
      const status = span.status === 'success' ? 'OK' : 'ERR';
      const duration = span.durationMs ? `${span.durationMs}ms` : 'running';
      lines.push(`${indent}[${status}] ${span.operationName} (${duration})`);
    }

    return lines.join('\n');
  }
}
