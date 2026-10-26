import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Add a knowledge item for a project */
  async create(data: {
    projectId: string;
    category: string;
    question: string;
    answer: string;
    priority?: number;
  }) {
    return this.prisma.knowledgeItem.create({ data });
  }

  /** Get all knowledge items for a project, optionally filtered by category */
  async findByProject(projectId: string, category?: string) {
    return this.prisma.knowledgeItem.findMany({
      where: {
        projectId,
        isApproved: true,
        ...(category && { category }),
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /** Get knowledge context for AI — combines all approved items into a string */
  async getContextForProject(projectId: string): Promise<string> {
    const items = await this.prisma.knowledgeItem.findMany({
      where: { projectId, isApproved: true },
      orderBy: [{ priority: 'desc' }, { category: 'asc' }],
    });

    return items
      .map((item) => `[${item.category}] Q: ${item.question}\nA: ${item.answer}`)
      .join('\n\n');
  }

  /** Approve a knowledge item */
  async approve(id: string) {
    return this.prisma.knowledgeItem.update({
      where: { id },
      data: { isApproved: true },
    });
  }

  /** Update a knowledge item */
  async update(id: string, data: { question?: string; answer?: string; priority?: number }) {
    return this.prisma.knowledgeItem.update({ where: { id }, data });
  }

  /** Delete a knowledge item */
  async delete(id: string) {
    return this.prisma.knowledgeItem.delete({ where: { id } });
  }
}
