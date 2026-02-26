import { GateResult } from '../types';

interface RateState {
  requestsUsed: number;
  requestsLimit: number;
  windowStartedAt: number;
  windowDurationMs: number;
}

/**
 * 限流器
 * 职责单一：基于滑动窗口的请求频率控制
 * 不关心预算、权限等问题
 */
export class RateLimiter {
  private states = new Map<string, RateState>();

  init(userId: string, limit: number, windowMs: number = 60_000): void {
    this.states.set(userId, {
      requestsUsed: 0,
      requestsLimit: limit,
      windowStartedAt: Date.now(),
      windowDurationMs: windowMs,
    });
  }

  check(userId: string): GateResult {
    const state = this.states.get(userId);
    if (!state) {
      return { allowed: false, reason: `用户 "${userId}" 未初始化限流配置` };
    }

    this.resetIfExpired(state);

    if (state.requestsUsed >= state.requestsLimit) {
      const resetsIn = Math.ceil((state.windowStartedAt + state.windowDurationMs - Date.now()) / 1000);
      return { allowed: false, reason: `请求频率超限 (${state.requestsUsed}/${state.requestsLimit})，${resetsIn}s 后重置` };
    }

    return { allowed: true };
  }

  consume(userId: string): void {
    const state = this.states.get(userId);
    if (!state) return;
    this.resetIfExpired(state);
    state.requestsUsed++;
  }

  private resetIfExpired(state: RateState): void {
    if (Date.now() - state.windowStartedAt >= state.windowDurationMs) {
      state.requestsUsed = 0;
      state.windowStartedAt = Date.now();
    }
  }
}
