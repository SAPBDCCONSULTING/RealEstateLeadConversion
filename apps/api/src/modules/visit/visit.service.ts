import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { VisitRequestStatus, VisitStatus } from '@prisma/client';

@Injectable()
export class VisitService {
  private readonly logger = new Logger(VisitService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Create a visit request */
  async createVisitRequest(data: {
    leadId: string;
    projectId: string;
    requestedSlot?: Date;
    assignedToId?: string;
  }) {
    return this.prisma.visitRequest.create({
      data: {
        leadId: data.leadId,
        projectId: data.projectId,
        requestedSlot: data.requestedSlot,
        assignedToId: data.assignedToId,
        status: VisitRequestStatus.PENDING_CONFIRMATION,
      },
      include: { lead: { include: { contact: true } }, project: true },
    });
  }

  /** Confirm a visit request → create a Visit */
  async confirmVisitRequest(requestId: string, scheduledAt: Date, assignedToId?: string) {
    const request = await this.prisma.visitRequest.update({
      where: { id: requestId },
      data: {
        status: VisitRequestStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
    });

    return this.prisma.visit.create({
      data: {
        visitRequestId: request.id,
        leadId: request.leadId,
        projectId: request.projectId,
        scheduledAt,
        assignedToId: assignedToId ?? request.assignedToId,
        status: VisitStatus.UPCOMING,
      },
    });
  }

  /** Decline a visit request */
  async declineVisitRequest(requestId: string, reason: string) {
    return this.prisma.visitRequest.update({
      where: { id: requestId },
      data: {
        status: VisitRequestStatus.DECLINED,
        declinedReason: reason,
      },
    });
  }

  /** Mark visit as completed */
  async completeVisit(visitId: string, completedById: string, feedback?: string) {
    return this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.COMPLETED,
        completedAt: new Date(),
        completedById,
        feedback,
      },
    });
  }

  /** Mark visit as no-show */
  async markNoShow(visitId: string) {
    return this.prisma.visit.update({
      where: { id: visitId },
      data: { status: VisitStatus.NO_SHOW },
    });
  }

  /** List visits by tenant and optional filters */
  async findVisits(params: {
    tenantId: string;
    status?: VisitStatus;
    projectId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const { tenantId, status, projectId, page = 1, pageSize = 20 } = params;
    const skip = (page - 1) * pageSize;

    const where = {
      lead: { tenantId },
      ...(status && { status }),
      ...(projectId && { projectId }),
    };

    const [data, total] = await Promise.all([
      this.prisma.visit.findMany({
        where,
        include: {
          lead: { include: { contact: true } },
          project: true,
          assignedTo: true,
        },
        skip,
        take: pageSize,
        orderBy: { scheduledAt: 'asc' },
      }),
      this.prisma.visit.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    };
  }

  /** Get upcoming visits for reminders */
  async getUpcomingVisits(withinHours: number) {
    const now = new Date();
    const cutoff = new Date(now.getTime() + withinHours * 60 * 60 * 1000);

    return this.prisma.visit.findMany({
      where: {
        status: VisitStatus.UPCOMING,
        scheduledAt: { gte: now, lte: cutoff },
      },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });
  }
}
