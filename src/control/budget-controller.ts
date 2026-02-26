import { GateResult } from '../types';

interface BudgetState {
  used: number;
  limit: number;  // -1 = 不限
}

/**
 * 预算控制器
 * 职责单一：追踪和限制用户的花费
 * 不关心请求频率、权限等问题
 */
export class BudgetController {
  private budgets = new Map<string, BudgetState>();

  init(userId: string, limitUsd: number): void {
    this.budgets.set(userId, { used: 0, limit: limitUsd });
  }

  check(userId: string): GateResult {
    const budget = this.budgets.get(userId);
    if (!budget) {
      return { allowed: true }; // 没有配置预算 = 不限制
    }

    if (budget.limit > 0 && budget.used >= budget.limit) {
      return { allowed: false, reason: `预算已用尽 ($${budget.used.toFixed(4)} / $${budget.limit.toFixed(4)})` };
    }

    return { allowed: true };
  }

  consume(userId: string, costUsd: number): void {
    const budget = this.budgets.get(userId);
    if (budget) budget.used += costUsd;
  }

  getUsed(userId: string): number {
    return this.budgets.get(userId)?.used || 0;
  }

  getLimit(userId: string): number {
    return this.budgets.get(userId)?.limit || -1;
  }
}
