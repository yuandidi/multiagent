import { prisma } from './db';
import { WorkspaceRole } from '@prisma/client';

/**
 * 工作空间 Service — 多租户隔离的核心
 */
export const workspaceService = {
  async create(data: { name: string; description?: string; ownerId: string }) {
    return prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({ data });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: data.ownerId,
          role: WorkspaceRole.OWNER,
        },
      });

      return workspace;
    });
  },

  async findByUser(userId: string) {
    const memberships = await prisma.workspaceMember.findMany({
      where: { userId },
      include: { workspace: true },
    });
    return memberships.map((m) => ({ ...m.workspace, role: m.role }));
  },

  async findById(id: string) {
    return prisma.workspace.findUnique({ where: { id } });
  },

  async getMembers(workspaceId: string) {
    return prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: { select: { id: true, email: true, name: true, avatar: true } } },
    });
  },

  async addMember(workspaceId: string, userId: string, role: WorkspaceRole = WorkspaceRole.MEMBER) {
    return prisma.workspaceMember.create({
      data: { workspaceId, userId, role },
    });
  },
};
