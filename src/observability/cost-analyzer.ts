import { TokenSnapshot, AggregatedMetrics } from '../types';

/**
 * 模型定价表（每 1M Token 的美元价格）
 * 实际生产中这个表应该从配置或 API 动态获取
 */
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gemini-3-flash-preview':  { input: 0.10,  output: 0.40  },
  'gemini-1.5-flash':        { input: 0.075, output: 0.30  },
  'gemini-1.5-pro':          { input: 3.50,  output: 10.50 },
  'gpt-4o':                  { input: 2.50,  output: 10.00 },
  'gpt-4o-mini':             { input: 0.15,  output: 0.60  },
  'claude-3.5-sonnet':       { input: 3.00,  output: 15.00 },
  'mock':                    { input: 0,     output: 0     },
};

/**
 * Token 用量与成本分析器
 * 追踪每次调用的 Token 消耗，估算实际花费
 */
export class CostAnalyzer {
  private snapshots: TokenSnapshot[] = [];
  private toolCallCounts = new Map<string, number>();
  private sessionSet = new Set<string>();
  private errorCount = 0;
  private totalSteps = 0;

  /**
   * 记录一次模型调用的 Token 消耗
   */
  recordTokenUsage(sessionId: string, model: string, promptTokens: number, completionTokens: number): void {
    this.sessionSet.add(sessionId);

    const pricing = MODEL_PRICING[model] || { input: 0, output: 0 };
    const estimatedCostUsd = 
      (promptTokens / 1_000_000) * pricing.input +
      (completionTokens / 1_000_000) * pricing.output;

    this.snapshots.push({
      sessionId,
      model,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      estimatedCostUsd,
      timestamp: Date.now(),
    });
  }

  recordToolCall(toolName: string): void {
    this.toolCallCounts.set(toolName, (this.toolCallCounts.get(toolName) || 0) + 1);
  }

  recordStep(): void {
    this.totalSteps++;
  }

  recordError(): void {
    this.errorCount++;
  }

  /**
   * 获取聚合指标
   */
  getMetrics(): AggregatedMetrics {
    const totalTokens = this.snapshots.reduce((sum, s) => sum + s.totalTokens, 0);
    const totalCostUsd = this.snapshots.reduce((sum, s) => sum + s.estimatedCostUsd, 0);
    const totalSessions = this.sessionSet.size;

    return {
      totalSessions,
      totalTokens,
      totalCostUsd,
      avgTokensPerSession: totalSessions > 0 ? totalTokens / totalSessions : 0,
      avgStepsPerSession: totalSessions > 0 ? this.totalSteps / totalSessions : 0,
      toolCallCount: Object.fromEntries(this.toolCallCounts),
      errorRate: this.totalSteps > 0 ? this.errorCount / this.totalSteps : 0,
    };
  }

  /**
   * 打印成本报告
   */
  formatReport(): string {
    const m = this.getMetrics();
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
}
