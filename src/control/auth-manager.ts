import { GateResult } from '../types';
import { APIKeyManager } from './api-key-manager';

/**
 * 认证管理器
 * 职责单一：验证 API Key 是否存在且处于启用状态
 * 不关心权限、配额等问题
 */
export class AuthManager {
  constructor(private keyManager: APIKeyManager) {}

  authenticate(apiKey: string): GateResult {
    const record = this.keyManager.resolve(apiKey);

    if (!record) {
      return { allowed: false, reason: 'API Key 不存在' };
    }

    if (!record.enabled) {
      return { allowed: false, reason: 'API Key 已被禁用' };
    }

    return { allowed: true };
  }
}
