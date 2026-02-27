import { v4 as uuidv4 } from 'uuid';
import { Message, MemoryStore, SessionContext, MemoryMessage } from '../types';
import { conversationService } from '../platform';
import { MessageCache } from './message-cache';
import { dbRowToMemoryMessage, messageToDbInput } from './message-mapper';
import { Logger } from '../observability/logger';

/**
 * 持久化记忆存储 — 基于 Prisma 实现 MemoryStore 接口
 *
 * 职责：编排缓存层和持久化层的协作
 *   - 缓存策略 → 委托给 MessageCache
 *   - 数据转换 → 委托给 message-mapper
 *   - 持久化 I/O → 委托给 conversationService
 */
export class PersistentMemoryStore implements MemoryStore {
  private sessions = new Map<string, SessionContext>();
  private cache = new MessageCache();
  private log: Logger;

  constructor(logger?: Logger) {
    this.log = logger?.child('Memory') ?? new Logger().child('Memory');
  }

  async createSession(sessionId: string, userId?: string): Promise<SessionContext> {
    const session: SessionContext = {
      sessionId,
      userId,
      createdAt: Date.now(),
    };
    this.sessions.set(sessionId, session);
    this.cache.init(sessionId);
    return session;
  }

  async getSession(sessionId: string): Promise<SessionContext | null> {
    if (this.sessions.has(sessionId)) {
      return this.sessions.get(sessionId)!;
    }

    const conv = await conversationService.findById(sessionId);
    if (!conv) return null;

    const session: SessionContext = {
      sessionId: conv.id,
      userId: conv.userId ?? undefined,
      createdAt: conv.createdAt.getTime(),
    };
    this.sessions.set(sessionId, session);
    return session;
  }

  async addMessage(sessionId: string, message: Message, metadata?: Record<string, any>): Promise<MemoryMessage> {
    if (!this.sessions.has(sessionId)) {
      await this.createSession(sessionId);
    }

    const memoryMessage: MemoryMessage = {
      ...message,
      id: uuidv4(),
      createdAt: Date.now(),
      metadata,
    };

    this.cache.push(sessionId, memoryMessage);

    conversationService
      .addMessage(sessionId, messageToDbInput(message, metadata))
      .catch((err) => this.log.error('Persist message failed', {
        sessionId,
        error: err instanceof Error ? err.message : String(err),
      }));

    return memoryMessage;
  }

  async addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]> {
    const results: MemoryMessage[] = [];
    for (const msg of messages) {
      results.push(await this.addMessage(sessionId, msg));
    }
    return results;
  }

  async getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]> {
    if (this.cache.has(sessionId)) {
      const msgs = this.cache.get(sessionId);
      return limit && limit > 0 ? msgs.slice(-limit) : msgs;
    }

    const dbMessages = await conversationService.getMessages(sessionId);
    const memoryMessages = dbMessages.map(dbRowToMemoryMessage);
    this.cache.load(sessionId, memoryMessages);

    return limit && limit > 0 ? memoryMessages.slice(-limit) : memoryMessages;
  }

  async clearSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    this.cache.clear(sessionId);
  }
}
