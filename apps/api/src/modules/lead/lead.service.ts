import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { LeadStatus, Prisma } from '@prisma/client';

@Injectable()
export class LeadService {
  private readonly logger = new Logger(LeadService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Create a new lead, deduplicating the contact */
  async createLead(data: {
    tenantId: string;
    phone: string;
    name?: string;
    email?: string;
    source: string;
    projectId?: string;
    sourceDetail?: Record<string, unknown>;
  }) {
    // Upsert contact first
    const contact = await this.prisma.contact.upsert({
      where: {
        tenantId_phone: { tenantId: data.tenantId, phone: data.phone },
      },
      create: {
        tenantId: data.tenantId,
        phone: data.phone,
        name: data.name,
        email: data.email,
        source: data.source,
      },
      update: {
        name: data.name || undefined,
        email: data.email || undefined,
      },
    });

    // Create the lead
    return this.prisma.lead.create({
      data: {
        tenantId: data.tenantId,
        contactId: contact.id,
        projectId: data.projectId,
        source: data.source as any,
        sourceDetail: (data.sourceDetail ?? {}) as Prisma.InputJsonValue,
        status: LeadStatus.NEW,
      },
      include: { contact: true, project: true },
    });
  }

  /** Find a lead by ID */
  async findById(id: string, tenantId: string) {
    return this.prisma.lead.findFirst({
      where: { id, tenantId },
      include: {
        contact: true,
        project: true,
        assignedTo: true,
        qualificationProfile: true,
      },
    });
  }

  /** List leads with pagination and filters */
  async findAll(params: {
    tenantId: string;
    status?: LeadStatus;
    assignedToId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const { tenantId, status, assignedToId } = params;
    const page = Number(params.page) > 0 ? Math.floor(Number(params.page)) : 1;
    const pageSize = Number(params.pageSize) > 0 ? Math.floor(Number(params.pageSize)) : 20;
    const skip = (page - 1) * pageSize;

    const where: Prisma.LeadWhereInput = {
      tenantId,
      ...(status && { status }),
      ...(assignedToId && { assignedToId }),
    };

    const [data, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        include: { contact: true, project: true, assignedTo: true, qualificationProfile: true },
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /** Update lead status */
  async updateStatus(id: string, tenantId: string, status: LeadStatus) {
    return this.prisma.lead.updateMany({
      where: { id, tenantId },
      data: { status },
    });
  }

  /** Assign lead to a sales user */
  async assignTo(id: string, tenantId: string, userId: string) {
    return this.prisma.lead.updateMany({
      where: { id, tenantId },
      data: { assignedToId: userId },
    });
  }
}
