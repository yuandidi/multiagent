import { prisma } from './db';
import { WorkspaceRole } from '@prisma/client';

/**
 * 用户 Service — 用户的注册和查询
 */
export const userService = {
  async create(data: { email: string; name: string; password: string }) {
    return prisma.user.create({ data });
  },

  async findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } });
  },

  async findById(id: string) {
    return prisma.user.findUnique({ where: { id } });
  },
};

/**
 * 工作空间 Service — 多租户隔离的核心
 */
export const workspaceService = {
  async create(data: { name: string; description?: string; ownerId: string }) {
    return prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({ data });

      // 自动将创建者加为 OWNER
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
