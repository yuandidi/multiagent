import { MemoryMessage } from '../types';

/**
 * 会话消息缓存 — 纯内存级的读写缓存
 *
 * 职责单一：管理消息的内存缓存和冷启动标记
 * 不关心数据来自哪里、写到哪里
 */
export class MessageCache {
  private cache = new Map<string, MemoryMessage[]>();
  private loaded = new Set<string>();

  has(sessionId: string): boolean {
    return this.loaded.has(sessionId) && this.cache.has(sessionId);
  }

  get(sessionId: string): MemoryMessage[] {
    return this.cache.get(sessionId) ?? [];
  }

  init(sessionId: string): void {
    if (!this.cache.has(sessionId)) {
      this.cache.set(sessionId, []);
    }
    this.loaded.add(sessionId);
  }

  push(sessionId: string, message: MemoryMessage): void {
    this.init(sessionId);
    this.cache.get(sessionId)!.push(message);
  }

  load(sessionId: string, messages: MemoryMessage[]): void {
    this.cache.set(sessionId, messages);
    this.loaded.add(sessionId);
  }

  clear(sessionId: string): void {
    this.cache.delete(sessionId);
    this.loaded.delete(sessionId);
  }
}
