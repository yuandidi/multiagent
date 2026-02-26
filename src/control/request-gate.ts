import { Permission, GateResult } from '../types';
import { APIKeyManager } from './api-key-manager';
import { AuthManager } from './auth-manager';
import { PermissionController } from './permission-controller';
import { RateLimiter } from './rate-limiter';
import { BudgetController } from './budget-controller';

/**
 * 请求门禁 — 控制平面的统一入口
 *
 * 职责：编排，按顺序调用各个独立的控制器
 * 不包含任何校验逻辑本身
 *
 *   请求 → [认证] → [授权] → [限流] → [预算] → 放行
 */
export class RequestGate {
  private auth: AuthManager;
  private permission: PermissionController;

  constructor(
    private keyManager: APIKeyManager,
    private rateLimiter: RateLimiter,
    private budgetController: BudgetController,
  ) {
    this.auth = new AuthManager(keyManager);
    this.permission = new PermissionController(keyManager);
  }

  check(apiKey: string, requiredPermissions: Permission[]): GateResult {
    // 1. 认证
    const authResult = this.auth.authenticate(apiKey);
    if (!authResult.allowed) return authResult;

    // 2. 授权
    const permResult = this.permission.check(apiKey, requiredPermissions);
    if (!permResult.allowed) return permResult;

    // 3. 限流
    const record = this.keyManager.resolve(apiKey)!;
    const rateResult = this.rateLimiter.check(record.userId);
    if (!rateResult.allowed) return rateResult;

    // 4. 预算
    const budgetResult = this.budgetController.check(record.userId);
    if (!budgetResult.allowed) return budgetResult;

    return { allowed: true };
  }

  consume(apiKey: string, costUsd: number = 0): void {
    const record = this.keyManager.resolve(apiKey);
    if (!record) return;
    this.rateLimiter.consume(record.userId);
    if (costUsd > 0) {
      this.budgetController.consume(record.userId, costUsd);
    }
  }
}
