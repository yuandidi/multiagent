import { Permission, GateResult } from '../types';
import { APIKeyManager } from './api-key-manager';
import { RateLimiter } from './rate-limiter';
import { BudgetController } from './budget-controller';
import { createAuthManager } from './auth-manager';
import { createPermissionController } from './permission-controller';

/**
 * 请求门禁（工厂函数）
 * 职责单一：按顺序编排四个独立的校验步骤
 *   请求 → [认证] → [授权] → [限流] → [预算] → 放行
 */
export function createRequestGate(
  keyManager: APIKeyManager,
  rateLimiter: RateLimiter,
  budgetController: BudgetController,
) {
  const auth = createAuthManager(keyManager);
  const permission = createPermissionController(keyManager);

  return {
    check(apiKey: string, requiredPermissions: Permission[]): GateResult {
      const authResult = auth.authenticate(apiKey);
      if (!authResult.allowed) return authResult;

      const permResult = permission.check(apiKey, requiredPermissions);
      if (!permResult.allowed) return permResult;

      const record = keyManager.resolve(apiKey)!;
      const rateResult = rateLimiter.check(record.userId);
      if (!rateResult.allowed) return rateResult;

      const budgetResult = budgetController.check(record.userId);
      if (!budgetResult.allowed) return budgetResult;

      return { allowed: true };
    },

    consume(apiKey: string, costUsd: number = 0): void {
      const record = keyManager.resolve(apiKey);
      if (!record) return;
      rateLimiter.consume(record.userId);
      if (costUsd > 0) {
        budgetController.consume(record.userId, costUsd);
      }
    },
  };
}
