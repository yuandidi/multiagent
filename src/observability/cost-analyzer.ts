import { TokenSnapshot, AggregatedMetrics } from '../types';

// 定价单位：USD per 1M tokens
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'gemini-3-flash-preview':  { input: 0.10,  output: 0.40  },
  'gemini-1.5-flash':        { input: 0.075, output: 0.30  },
  'gemini-1.5-pro':          { input: 3.50,  output: 10.50 },
  'gpt-4o':                  { input: 2.50,  output: 10.00 },
  'gpt-4o-mini':             { input: 0.15,  output: 0.60  },
  'claude-3.5-sonnet':       { input: 3.00,  output: 15.00 },
  // 阿里百炼 DashScope 系列（按 ¥ 转 USD，约 1:7.2）
  'qwen-plus':               { input: 0.11,  output: 0.42  },
  'qwen-max':                { input: 0.56,  output: 1.67  },
  'qwen-turbo':              { input: 0.04,  output: 0.17  },
  'qwen-long':               { input: 0.07,  output: 0.28  },
  'mock':                    { input: 0,     output: 0     },
};

/**
 * 成本分析器（Class — 有可变状态 snapshots, toolCallCounts 等）
 * 职责单一：数据的记录和聚合计算
 * 格式化展示由 formatters.ts 负责
 */
export class CostAnalyzer {
  private snapshots: TokenSnapshot[] = [];
  private toolCallCounts = new Map<string, number>();
  private sessionSet = new Set<string>();
  private errorCount = 0;
  private totalSteps = 0;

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
}
