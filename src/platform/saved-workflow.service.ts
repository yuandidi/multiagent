import { prisma } from './db';

export const savedWorkflowService = {
  async save(input: { name: string; description?: string; graph: string }) {
    return prisma.savedWorkflow.create({
      data: {
        name: input.name,
        description: input.description,
        graph: input.graph,
      },
    });
  },

  async list() {
    return prisma.savedWorkflow.findMany({
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, description: true, createdAt: true, updatedAt: true },
    });
  },

  async findById(id: string) {
    return prisma.savedWorkflow.findUnique({ where: { id } });
  },

  async update(id: string, input: { name?: string; description?: string; graph?: string }) {
    return prisma.savedWorkflow.update({ where: { id }, data: input });
  },

  async delete(id: string) {
    return prisma.savedWorkflow.delete({ where: { id } });
  },
};
