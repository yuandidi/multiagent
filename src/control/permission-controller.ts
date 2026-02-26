import { Permission, GateResult } from '../types';
import { APIKeyManager } from './api-key-manager';

/**
 * 权限控制器
 * 职责单一：检查某个 Key 是否拥有所需的权限
 * 不关心 Key 是否有效（那是 AuthManager 的事）
 */
export class PermissionController {
  constructor(private keyManager: APIKeyManager) {}

  check(apiKey: string, required: Permission[]): GateResult {
    const record = this.keyManager.resolve(apiKey);
    if (!record) {
      return { allowed: false, reason: 'Key 不存在，无法检查权限' };
    }

    // Admin 拥有所有权限
    if (record.permissions.includes(Permission.ADMIN)) {
      return { allowed: true };
    }

    const missing = required.filter(p => !record.permissions.includes(p));
    if (missing.length > 0) {
      return { allowed: false, reason: `缺少权限: [${missing.join(', ')}]` };
    }

    return { allowed: true };
  }
}
