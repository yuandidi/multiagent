import { Message, MemoryMessage, Role } from '../types';

type DbMessageRow = {
  id: string;
  role: string;
  content: string;
  name?: string | null;
  toolCallId?: string | null;
  toolCalls?: string | null;
  createdAt: Date;
};

export type DbMessageInput = {
  role: Role;
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: any[];
  tokenCount?: number;
  durationMs?: number;
};

const VALID_ROLES: Set<string> = new Set(['system', 'user', 'assistant', 'tool']);

function toRole(raw: string): Role {
  if (VALID_ROLES.has(raw)) return raw as Role;
  return 'user';
}

export function dbRowToMemoryMessage(row: DbMessageRow): MemoryMessage {
  return {
    id: row.id,
    role: toRole(row.role),
    content: row.content,
    name: row.name ?? undefined,
    toolCallId: row.toolCallId ?? undefined,
    toolCalls: row.toolCalls ? JSON.parse(row.toolCalls) : undefined,
    createdAt: row.createdAt.getTime(),
  };
}

export function messageToDbInput(message: Message, metadata?: Record<string, any>): DbMessageInput {
  return {
    role: message.role,
    content: message.content,
    name: message.name,
    toolCallId: message.toolCallId,
    toolCalls: message.toolCalls,
    tokenCount: metadata?.tokenCount as number | undefined,
    durationMs: metadata?.durationMs as number | undefined,
  };
}
