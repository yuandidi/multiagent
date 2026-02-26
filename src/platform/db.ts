import { PrismaClient } from '@prisma/client';

/**
 * 全局单例的 Prisma Client
 * 避免开发热重载时重复创建数据库连接
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
