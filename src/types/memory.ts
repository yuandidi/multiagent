import { Message } from './model';

export interface MemoryMessage extends Message {
  id: string;
  createdAt: number;
  metadata?: Record<string, any>;
}

export interface SessionContext {
  sessionId: string;
  userId?: string;
  createdAt: number;
  metadata?: Record<string, any>;
}

export interface MemoryStore {
  createSession(sessionId: string, userId?: string): Promise<SessionContext>;
  getSession(sessionId: string): Promise<SessionContext | null>;
  addMessage(sessionId: string, message: Message, metadata?: Record<string, any>): Promise<MemoryMessage>;
  addMessages(sessionId: string, messages: Message[]): Promise<MemoryMessage[]>;
  getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]>;
  clearSession(sessionId: string): Promise<void>;
}
