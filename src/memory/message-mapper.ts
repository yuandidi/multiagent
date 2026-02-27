import { Message, MemoryMessage } from '../types';

/**
 * 消息格式转换器 — DB 记录 ↔ MemoryMessage
 *
 * 职责单一：数据库行和内存对象之间的双向转换
 */
export function dbRowToMemoryMessage(row: {
  id: string;
  role: string;
  content: string;
  name?: string | null;
  toolCallId?: string | null;
  toolCalls?: string | null;
  createdAt: Date;
}): MemoryMessage {
  return {
    id: row.id,
    role: row.role as any,
    content: row.content,
    name: row.name ?? undefined,
    toolCallId: row.toolCallId ?? undefined,
    toolCalls: row.toolCalls ? JSON.parse(row.toolCalls) : undefined,
    createdAt: row.createdAt.getTime(),
  };
}

export function messageToDbInput(message: Message, metadata?: Record<string, any>) {
  return {
    role: message.role as any,
    content: message.content,
    name: message.name,
    toolCallId: message.toolCallId,
    toolCalls: message.toolCalls,
    tokenCount: metadata?.tokenCount as number | undefined,
    durationMs: metadata?.durationMs as number | undefined,
  };
}
