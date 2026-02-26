import { APIKeyRecord } from '../types';

/**
 * API Key 存储
 * 职责单一：Key 的 CRUD，不负责任何校验逻辑
 */
export class APIKeyManager {
  private keys = new Map<string, APIKeyRecord>();

  register(record: APIKeyRecord): void {
    if (this.keys.has(record.key)) {
      throw new Error(`API Key 已存在: ${record.key.substring(0, 8)}...`);
    }
    this.keys.set(record.key, record);
  }

  resolve(key: string): APIKeyRecord | undefined {
    return this.keys.get(key);
  }

  disable(key: string): void {
    const record = this.keys.get(key);
    if (record) record.enabled = false;
  }
}
