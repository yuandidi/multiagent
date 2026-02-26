import { GateResult } from '../types';
import { APIKeyManager } from './api-key-manager';

/**
 * 认证管理器（工厂函数）
 * 职责单一：验证 API Key 是否存在且处于启用状态
 */
export function createAuthManager(keyManager: APIKeyManager) {
  return {
    authenticate(apiKey: string): GateResult {
      const record = keyManager.resolve(apiKey);
      if (!record) return { allowed: false, reason: 'API Key 不存在' };
      if (!record.enabled) return { allowed: false, reason: 'API Key 已被禁用' };
      return { allowed: true };
    },
  };
}
