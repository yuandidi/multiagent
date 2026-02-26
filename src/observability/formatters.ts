import { Trace } from '../types';

/**
 * Trace 格式化器（纯函数）
 * 将 Trace 数据格式化为终端可视化的调用树
 */
export function formatTrace(trace: Trace): string {
  const lines: string[] = [];
  lines.push(`Trace: ${trace.traceId} | Session: ${trace.sessionId}`);
  lines.push(`Duration: ${(trace.endTime || Date.now()) - trace.startTime}ms`);
  lines.push('');

  const sorted = [...trace.spans].sort((a, b) => a.startTime - b.startTime);
  for (const span of sorted) {
    const indent = span.parentSpanId ? '  └─ ' : '├─ ';
    const status = span.status === 'success' ? 'OK' : 'ERR';
    const duration = span.durationMs ? `${span.durationMs}ms` : 'running';
    lines.push(`${indent}[${status}] ${span.operationName} (${duration})`);
  }

  return lines.join('\n');
}

/**
 * 成本报告格式化器（纯函数）
 * 将聚合指标格式化为 ASCII 仪表盘
 */
export function formatCostReport(metrics: {
  totalSessions: number;
  totalTokens: number;
  totalCostUsd: number;
  avgTokensPerSession: number;
  avgStepsPerSession: number;
  toolCallCount: Record<string, number>;
  errorRate: number;
}): string {
  const m = metrics;
  const lines = [
    '╔══════════════════════════════════════╗',
    '║         Agent Runtime 指标仪表盘       ║',
    '╠══════════════════════════════════════╣',
    `║  总会话数:     ${String(m.totalSessions).padStart(20)} ║`,
    `║  总 Token:     ${String(m.totalTokens).padStart(20)} ║`,
    `║  总成本(USD):  ${('$' + m.totalCostUsd.toFixed(6)).padStart(20)} ║`,
    `║  平均 Token/会话: ${String(Math.round(m.avgTokensPerSession)).padStart(17)} ║`,
    `║  平均 步数/会话:  ${String(m.avgStepsPerSession.toFixed(1)).padStart(17)} ║`,
    `║  错误率:       ${(m.errorRate * 100).toFixed(1).padStart(18)}% ║`,
    '╠══════════════════════════════════════╣',
    '║  工具调用统计:                          ║',
  ];

  for (const [tool, count] of Object.entries(m.toolCallCount)) {
    lines.push(`║    ${tool.padEnd(20)} ${String(count).padStart(10)} 次 ║`);
  }

  lines.push('╚══════════════════════════════════════╝');
  return lines.join('\n');
}
