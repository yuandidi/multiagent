import { v4 as uuidv4 } from 'uuid';
import { Message } from '../model/types';
import { MemoryStore, SessionContext, MemoryMessage } from './types';

/**
 * 本地内存版记忆存储引擎，主要用于单机、无持久化场景。
 * 服务重启后记忆会丢失。
 */
export class InMemoryStore implements MemoryStore {
  // 保存会话信息
  private sessions = new Map<string, SessionContext>();
  // 维护会话和对应的消息列表
  private messages = new Map<string, MemoryMessage[]>();

  async createSession(sessionId: string, userId?: string): Promise<SessionContext> {
    if (this.sessions.has(sessionId)) {
      throw new Error(`会话已存在: ${sessionId}`);
    }

    const session: SessionContext = {
      sessionId,
      userId,
      createdAt: Date.now(),
    };

    this.sessions.set(sessionId, session);
    this.messages.set(sessionId, []); // 初始化一个空的消息列表

    return session;
  }

  async getSession(sessionId: string): Promise<SessionContext | null> {
    return this.sessions.get(sessionId) || null;
  }

  async addMessage(sessionId: string, message: Message, metadata?: Record<string, any>): Promise<MemoryMessage> {
    // 确保会话存在
    if (!this.sessions.has(sessionId)) {
      await this.createSession(sessionId);
    }

    const memoryMessage: MemoryMessage = {
      ...message,
      id: uuidv4(), // 给消息赋一个全局唯一的 ID，这在未来前端绘制对话框的时候很重要
      createdAt: Date.now(),
      metadata,
    };

    const sessionMessages = this.messages.get(sessionId)!;
    sessionMessages.push(memoryMessage);

    return memoryMessage;
  }

  async addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]> {
    // 确保会话存在
    if (!this.sessions.has(sessionId)) {
      await this.createSession(sessionId);
    }

    const sessionMessages = this.messages.get(sessionId)!;
    const memoryMessages: MemoryMessage[] = messages.map(msg => ({
      ...msg,
      id: uuidv4(),
      createdAt: Date.now(),
    }));

    // 将这批新消息追加到会话里
    sessionMessages.push(...memoryMessages);

    return memoryMessages;
  }

  async getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]> {
    const sessionMessages = this.messages.get(sessionId) || [];
    
    // 如果没有 limit，返回全部；否则，只返回最近的 `limit` 条记忆
    if (limit && limit > 0) {
      return sessionMessages.slice(-limit);
    }
    
    return sessionMessages;
  }

  async clearSession(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
    this.messages.delete(sessionId);
  }
}
