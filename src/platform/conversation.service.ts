import { prisma } from './db';
import { MessageRole } from '@prisma/client';

/**
 * 对话 Service — 管理 Conversation 和 Message 的持久化
 * 替代原来 InMemoryStore 在平台场景下的角色
 */
export const conversationService = {
  async create(appId: string, userId?: string, title?: string) {
    return prisma.conversation.create({
      data: { appId, userId, title },
    });
  },

  async findById(id: string) {
    return prisma.conversation.findUnique({ where: { id } });
  },

  async listByApp(appId: string, limit = 20, offset = 0) {
    return prisma.conversation.findMany({
      where: { appId },
      orderBy: { updatedAt: 'desc' },
      take: limit,
      skip: offset,
    });
  },

  async addMessage(conversationId: string, data: {
    role: MessageRole;
    content: string;
    name?: string;
    toolCallId?: string;
    toolCalls?: any[];
    tokenCount?: number;
    durationMs?: number;
  }) {
    return prisma.conversationMessage.create({
      data: {
        conversationId,
        role: data.role,
        content: data.content,
        name: data.name,
        toolCallId: data.toolCallId,
        toolCalls: data.toolCalls ? JSON.stringify(data.toolCalls) : undefined,
        tokenCount: data.tokenCount,
        durationMs: data.durationMs,
      },
    });
  },

  async getMessages(conversationId: string) {
    return prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });
  },

  async delete(id: string) {
    return prisma.conversation.delete({ where: { id } });
  },
};
