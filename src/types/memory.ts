import { Message } from './model';

export interface MemoryMessage extends Message {
  /** 消息的全局唯一 ID */
  id: string;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

export interface SessionContext {
  sessionId: string;
  userId?: string;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

/** 记忆存储引擎的抽象接口。InMemoryStore 和 PersistentMemoryStore 都实现此接口 */
export interface MemoryStore {
  createSession(sessionId: string, userId?: string): Promise<SessionContext>;
  getSession(sessionId: string): Promise<SessionContext | null>;
  /** 追加一条消息到会话。如果会话不存在则自动创建 */
  addMessage(sessionId: string, message: Message, metadata?: Record<string, unknown>): Promise<MemoryMessage>;
  addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]>;
  /** 获取会话消息。limit 为空返回全部，正数返回最近 N 条 */
  getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]>;
  clearSession(sessionId: string): Promise<void>;
}
