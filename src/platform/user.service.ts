import { prisma } from './db';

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
