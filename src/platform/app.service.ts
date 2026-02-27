import { prisma } from './db';
import { AppType, AppStatus } from '@prisma/client';

export interface CreateAppInput {
  workspaceId: string;
  name: string;
  description?: string;
  icon?: string;
  type?: AppType;
  modelProvider?: string;
  modelName?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  enabledTools?: string[];
}

export interface UpdateAppInput {
  name?: string;
  description?: string;
  icon?: string;
  status?: AppStatus;
  modelProvider?: string;
  modelName?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  enabledTools?: string[];
  datasetIds?: string[];
  workflowGraph?: string;
}

/**
 * 应用 Service — Agent App 的 CRUD
 * 每个 App 相当于 Dify 里的一个应用 / Coze 里的一个 Bot
 */
export const appService = {
  async create(input: CreateAppInput) {
    return prisma.agentApp.create({
      data: {
        workspaceId: input.workspaceId,
        name: input.name,
        description: input.description,
        icon: input.icon,
        type: input.type ?? AppType.CHAT,
        modelProvider: input.modelProvider ?? 'gemini',
        modelName: input.modelName ?? process.env.DASHSCOPE_MODEL ?? 'qwen-plus',
        temperature: input.temperature ?? 0.7,
        maxTokens: input.maxTokens ?? 4096,
        systemPrompt: input.systemPrompt ?? '你是一个有用的智能助手。',
        enabledTools: JSON.stringify(input.enabledTools ?? []),
      },
    });
  },

  async findById(id: string) {
    return prisma.agentApp.findUnique({ where: { id } });
  },

  async listByWorkspace(workspaceId: string) {
    return prisma.agentApp.findMany({
      where: { workspaceId },
      orderBy: { updatedAt: 'desc' },
    });
  },

  async update(id: string, input: UpdateAppInput) {
    const data: any = { ...input };
    if (input.enabledTools) {
      data.enabledTools = JSON.stringify(input.enabledTools);
    }
    if (input.datasetIds) {
      data.datasetIds = JSON.stringify(input.datasetIds);
    }
    return prisma.agentApp.update({ where: { id }, data });
  },

  async delete(id: string) {
    return prisma.agentApp.delete({ where: { id } });
  },

  async publish(id: string) {
    return prisma.agentApp.update({
      where: { id },
      data: { status: AppStatus.PUBLISHED },
    });
  },

  async archive(id: string) {
    return prisma.agentApp.update({
      where: { id },
      data: { status: AppStatus.ARCHIVED },
    });
  },
};
