import { Permission } from './types';
import { APIKeyManager } from './control/api-key-manager';
import { RateLimiter } from './control/rate-limiter';
import { BudgetController } from './control/budget-controller';
import { RequestGate } from './control/request-gate';

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Control Plane 控制平面（单一职责重构后）\n');

  // 1. 各司其职地初始化
  const keyManager = new APIKeyManager();
  const rateLimiter = new RateLimiter();
  const budgetController = new BudgetController();
  const gate = new RequestGate(keyManager, rateLimiter, budgetController);

  // 2. 注册 API Keys（纯 CRUD，不含校验逻辑）
  keyManager.register({
    key: 'ak-admin-001', userId: 'alice',
    permissions: [Permission.ADMIN],
    rateLimit: 100, budgetLimitUsd: -1,
    createdAt: Date.now(), enabled: true,
  });
  keyManager.register({
    key: 'ak-user-002', userId: 'bob',
    permissions: [Permission.MODEL_ACCESS, Permission.TOOL_ACCESS],
    rateLimit: 5, budgetLimitUsd: 0.01,
    createdAt: Date.now(), enabled: true,
  });
  keyManager.register({
    key: 'ak-readonly-003', userId: 'charlie',
    permissions: [Permission.MODEL_ACCESS],
    rateLimit: 10, budgetLimitUsd: 1.00,
    createdAt: Date.now(), enabled: true,
  });

  // 各控制器独立初始化
  rateLimiter.init('alice', 100);
  rateLimiter.init('bob', 5);
  rateLimiter.init('charlie', 10);

  budgetController.init('alice', -1);
  budgetController.init('bob', 0.01);
  budgetController.init('charlie', 1.00);

  console.log('[Setup] 已注册 3 个 API Key\n');

  // ---- 测试场景 ----
  const test = (name: string, key: string, perms: Permission[]) => {
    const r = gate.check(key, perms);
    console.log(`[${name}] ${r.allowed ? '✓ 通过' : '✗ 拒绝: ' + r.reason}`);
    return r;
  };

  test('Admin 全权限', 'ak-admin-001', [Permission.MODEL_ACCESS, Permission.DAG_ACCESS]);
  test('普通用户访问 DAG (无权限)', 'ak-user-002', [Permission.DAG_ACCESS]);
  test('普通用户正常访问模型', 'ak-user-002', [Permission.MODEL_ACCESS]);
  gate.consume('ak-user-002', 0.003);
  test('无效 Key', 'ak-fake-key', [Permission.MODEL_ACCESS]);

  console.log();

  // 限流测试
  for (let i = 0; i < 5; i++) gate.consume('ak-user-002');
  test('请求频率超限 (Bob 6次/5限)', 'ak-user-002', [Permission.MODEL_ACCESS]);

  console.log();

  // 预算测试（重置限流来单独测试）
  rateLimiter.init('bob', 100);
  budgetController.consume('bob', 0.008);
  test('预算耗尽 (Bob $0.011/$0.01)', 'ak-user-002', [Permission.MODEL_ACCESS]);

  // 禁用 Key
  keyManager.disable('ak-readonly-003');
  test('Key 已禁用 (Charlie)', 'ak-readonly-003', [Permission.MODEL_ACCESS]);

  console.log('\n====== Control Plane 测试完成 ======');
}

main().catch(console.error);
