import { Message } from '../model/types';

/**
 * 记忆消息结构。
 * 相比底层模型的 Message，我们在记忆层会追加一些业务信息，比如 metadata、时间戳。
 */
export interface MemoryMessage extends Message {
  id: string;               // 唯一消息 ID
  createdAt: number;        // 创建时间
  metadata?: Record<string, any>; // 附加数据（例如 token 消耗，调用了哪个模型等）
}

/**
 * 会话上下文。代表一次 Agent 和用户交互的生命周期。
 */
export interface SessionContext {
  sessionId: string;
  userId?: string;
  createdAt: number;
  metadata?: Record<string, any>;
}

/**
 * 核心记忆存储接口
 * 无论底层是 Redis、PgSQL 还是本地内存，都必须实现该接口。
 */
export interface MemoryStore {
  /**
   * 初始化/创建新的会话
   */
  createSession(sessionId: string, userId?: string): Promise<SessionContext>;
  
  /**
   * 获取会话信息
   */
  getSession(sessionId: string): Promise<SessionContext | null>;

  /**
   * 向指定会话追加一条消息
   */
  addMessage(sessionId: string, message: Message, metadata?: Record<string, any>): Promise<MemoryMessage>;
  
  /**
   * 批量追加消息
   */
  addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]>;

  /**
   * 获取某个会话的所有历史消息
   */
  getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]>;

  /**
   * 清除指定会话的上下文
   */
  clearSession(sessionId: string): Promise<void>;
}
