import { v4 as uuidv4 } from 'uuid';
import { Message, MemoryStore, SessionContext, MemoryMessage } from '../types';

/**
 * 本地内存版记忆存储引擎，主要用于单机、无持久化场景。
 * 服务重启后记忆会丢失。
 */
export class InMemoryStore implements MemoryStore {
  private sessions = new Map<string, SessionContext>();
  private messages = new Map<string, MemoryMessage[]>();

  async createSession(sessionId: string, userId?: string): Promise<SessionContext> {
    if (this.sessions.has(sessionId)) {
      throw new Error(`会话已存在: ${sessionId}`);
    }

    const session: SessionContext = { sessionId, userId, createdAt: Date.now() };
    this.sessions.set(sessionId, session);
    this.messages.set(sessionId, []);
    return session;
  }

  async getSession(sessionId: string): Promise<SessionContext | null> {
    return this.sessions.get(sessionId) || null;
  }

  async addMessage(sessionId: string, message: Message, metadata?: Record<string, unknown>): Promise<MemoryMessage> {
    if (!this.sessions.has(sessionId)) {
      await this.createSession(sessionId);
    }

    const memoryMessage: MemoryMessage = {
      ...message,
      id: uuidv4(),
      createdAt: Date.now(),
      metadata,
    };

    this.messages.get(sessionId)!.push(memoryMessage);
    return memoryMessage;
  }

  async addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]> {
    if (!this.sessions.has(sessionId)) {
      await this.createSession(sessionId);
    }

    const memoryMessages: MemoryMessage[] = messages.map(msg => ({
      ...msg,
      id: uuidv4(),
      createdAt: Date.now(),
    }));

    this.messages.get(sessionId)!.push(...memoryMessages);
    return memoryMessages;
  }

  async getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]> {
    const sessionMessages = this.messages.get(sessionId) || [];
    return limit && limit > 0 ? sessionMessages.slice(-limit) : sessionMessages;
  }

  async clearSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    this.messages.delete(sessionId);
  }
}
