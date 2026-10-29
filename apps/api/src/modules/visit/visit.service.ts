import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { VisitRequestStatus, VisitStatus, LeadStatus, UserRole } from '@prisma/client';

@Injectable()
export class VisitService {
  private readonly logger = new Logger(VisitService.name);
  private readonly timeoutMinutes: number;
  private readonly appBaseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly whatsAppService: WhatsAppService,
    @InjectQueue('visit-reminders') private readonly visitQueue: Queue,
  ) {
    this.timeoutMinutes = this.configService.get<number>('SALESPERSON_CONFIRMATION_TIMEOUT_MINUTES', 15);
    this.appBaseUrl = this.configService.get<string>('APP_BASE_URL', 'http://localhost:3001');
  }

  /**
   * Returns standard visit slots for a project
   */
  async getAvailableSlots(projectId: string): Promise<Array<{ slot: string; label: string }>> {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    const dayAfter = new Date();
    dayAfter.setDate(dayAfter.getDate() + 2);

    const formatDate = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });

    return [
      { slot: `${formatDate(tomorrow)} at 11:00 AM`, label: `Tomorrow 11:00 AM` },
      { slot: `${formatDate(tomorrow)} at 03:00 PM`, label: `Tomorrow 03:00 PM` },
      { slot: `${formatDate(tomorrow)} at 05:00 PM`, label: `Tomorrow 05:00 PM` },
      { slot: `${formatDate(dayAfter)} at 11:00 AM`, label: `${formatDate(dayAfter)} 11:00 AM` },
      { slot: `${formatDate(dayAfter)} at 03:00 PM`, label: `${formatDate(dayAfter)} 03:00 PM` },
    ];
  }

  /**
   * Assigns an active sales executive using round-robin logic
   */
  async assignSalesperson(tenantId: string) {
    const executives = await this.prisma.user.findMany({
      where: {
        tenantId,
        role: UserRole.SALES_EXECUTIVE,
        isActive: true,
      },
      include: {
        visitRequests: {
          where: { status: VisitRequestStatus.PENDING_CONFIRMATION },
        },
      },
    });

    if (executives.length === 0) {
      // Fallback to customer admin
      const admin = await this.prisma.user.findFirst({
        where: { tenantId, role: UserRole.CUSTOMER_ADMIN },
      });
      return admin || null;
    }

    // Sort by fewest pending requests
    executives.sort((a, b) => a.visitRequests.length - b.visitRequests.length);
    return executives[0];
  }

  /**
   * Create a site visit request, assign salesperson, alert via WhatsApp, and start escalation timer
   */
  async createVisitRequest(data: {
    leadId: string;
    projectId: string;
    requestedSlot?: Date | string;
  }) {
    const lead = await this.prisma.lead.findUnique({
      where: { id: data.leadId },
      include: {
        contact: true,
        project: true,
        qualificationProfile: true,
      },
    });

    if (!lead) throw new Error('Lead not found');

    const assignedUser = await this.assignSalesperson(lead.tenantId);

    const slotDate = data.requestedSlot instanceof Date
      ? data.requestedSlot
      : data.requestedSlot ? new Date(data.requestedSlot) : new Date(Date.now() + 24 * 60 * 60 * 1000);

    const visitRequest = await this.prisma.visitRequest.create({
      data: {
        leadId: data.leadId,
        projectId: data.projectId,
        requestedSlot: slotDate,
        assignedToId: assignedUser?.id,
        status: VisitRequestStatus.PENDING_CONFIRMATION,
      },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });

    // Update lead status
    await this.prisma.lead.update({
      where: { id: data.leadId },
      data: { status: LeadStatus.VISIT_REQUESTED },
    });

    // 1. Send Alert to Salesperson
    if (assignedUser?.phone) {
      const quickConfirmUrl = `${this.appBaseUrl}/api/v1/visits/requests/${visitRequest.id}/quick-confirm`;
      const notificationText = [
        `🔔 *NEW SITE VISIT REQUEST*`,
        `Project: ${lead.project?.name || 'Project'}`,
        `Lead: ${lead.contact.name || 'Buyer'} (${lead.contact.phone})`,
        `BHK: ${lead.qualificationProfile?.configuration || 'Not specified'} | Budget: ${lead.qualificationProfile?.budget || 'Not specified'}`,
        `Slot Requested: ${slotDate.toLocaleString('en-IN')}`,
        ``,
        `👉 To confirm: Reply "CONFIRM ${visitRequest.id}" or click:`,
        `${quickConfirmUrl}`,
      ].join('\n');

      await this.whatsAppService.sendText(assignedUser.phone, notificationText);
    }

    // 2. Schedule Escalation Timer (BullMQ Delayed Job)
    const delayMs = this.timeoutMinutes * 60 * 1000;
    await this.visitQueue.add(
      'check-visit-confirmation-timeout',
      { visitRequestId: visitRequest.id },
      {
        delay: delayMs,
        jobId: `esc_timeout_${visitRequest.id}`,
        removeOnComplete: true,
      },
    );

    this.logger.log(`Created VisitRequest ${visitRequest.id} assigned to ${assignedUser?.name || 'Unassigned'}. Escalation timer set for ${this.timeoutMinutes} mins.`);

    return visitRequest;
  }

  /**
   * Salesperson confirms the visit request
   */
  async confirmVisitRequest(requestId: string, confirmedById?: string) {
    const request = await this.prisma.visitRequest.findUnique({
      where: { id: requestId },
      include: {
        lead: { include: { contact: true } },
        project: { include: { tenant: true } },
        assignedTo: true,
      },
    });

    if (!request) throw new Error('Visit request not found');

    if (request.status === VisitRequestStatus.CONFIRMED) {
      return { status: 'already_confirmed', requestId };
    }

    const scheduledAt = request.requestedSlot || new Date(Date.now() + 24 * 60 * 60 * 1000);

    // 1. Update Request
    await this.prisma.visitRequest.update({
      where: { id: requestId },
      data: {
        status: VisitRequestStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
    });

    // 2. Create Visit
    const visit = await this.prisma.visit.create({
      data: {
        visitRequestId: request.id,
        leadId: request.leadId,
        projectId: request.projectId,
        scheduledAt,
        assignedToId: confirmedById || request.assignedToId,
        status: VisitStatus.UPCOMING,
        isBillable: true,
      },
    });

    // 3. Update Lead Status
    await this.prisma.lead.update({
      where: { id: request.leadId },
      data: { status: LeadStatus.VISIT_BOOKED },
    });

    // 4. Send Confirmation WhatsApp to Buyer (with Location & Sales rep details)
    const repName = request.assignedTo?.name || 'our sales manager';
    const repPhone = request.assignedTo?.phone || 'our site helpline';
    const locationName = request.project.location || 'Site Office';
    const mapsLink = `https://maps.google.com/?q=${encodeURIComponent(`${request.project.name} ${request.project.city || ''}`)}`;

    const buyerMessage = [
      `🎉 *Site Visit Confirmed!*`,
      `We look forward to hosting you at *${request.project.name}*!`,
      ``,
      `📅 *Date & Time*: ${scheduledAt.toLocaleString('en-IN')}`,
      `📍 *Location*: ${locationName}`,
      `🗺️ *Map*: ${mapsLink}`,
      `👤 *Your Sales Consultant*: ${repName} (${repPhone})`,
      ``,
      `We will share a reminder 2 hours prior to your visit. See you soon!`,
    ].join('\n');

    await this.whatsAppService.sendText(request.lead.contact.phone, buyerMessage);

    this.logger.log(`VisitRequest ${requestId} CONFIRMED! Visit ${visit.id} created.`);
    return { success: true, visit, request };
  }

  /**
   * Salesperson declines the visit request
   */
  async declineVisitRequest(requestId: string, reason?: string) {
    const request = await this.prisma.visitRequest.findUnique({
      where: { id: requestId },
      include: {
        lead: { include: { contact: true } },
        project: true,
      },
    });

    if (!request) throw new Error('Visit request not found');

    await this.prisma.visitRequest.update({
      where: { id: requestId },
      data: {
        status: VisitRequestStatus.DECLINED,
        declinedReason: reason || 'Sales representative unavailable at requested time',
      },
    });

    // Notify buyer offering new slots
    const buyerMessage = [
      `Namaste ${request.lead.contact.name || ''}!`,
      `The requested slot for *${request.project.name}* is currently occupied by another private tour.`,
      `Would another time work for you? Please let us know your preferred morning or afternoon window!`,
    ].join('\n');

    await this.whatsAppService.sendText(request.lead.contact.phone, buyerMessage);
    return { success: true, status: 'declined' };
  }

  /**
   * Handle Escalation when Salesperson does not respond within timeout
   */
  async handleConfirmationTimeout(requestId: string) {
    const request = await this.prisma.visitRequest.findUnique({
      where: { id: requestId },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });

    if (!request || request.status !== VisitRequestStatus.PENDING_CONFIRMATION) {
      return; // Already resolved
    }

    this.logger.warn(`Escalation timeout fired for VisitRequest ${requestId}`);

    // 1. Find Sales Manager for Tenant
    const manager = await this.prisma.user.findFirst({
      where: {
        tenantId: request.lead.tenantId,
        role: { in: [UserRole.SALES_MANAGER, UserRole.CUSTOMER_ADMIN] },
        isActive: true,
      },
    });

    if (manager?.phone) {
      const alert = [
        `⚠️ *ESCALATION: PENDING VISIT REQUEST*`,
        `Visit request ${requestId} has had NO response for ${this.timeoutMinutes} minutes.`,
        `Assigned Rep: ${request.assignedTo?.name || 'Unassigned'}`,
        `Lead: ${request.lead.contact.name || 'Buyer'} (${request.lead.contact.phone})`,
        `Please review and reassign or confirm immediately.`,
      ].join('\n');

      await this.whatsAppService.sendText(manager.phone, alert);
    }

    // 2. Reassurance message to Buyer
    const buyerReassurance = `We are finalizing your requested slot with our site team and will send you your confirmation details shortly!`;
    await this.whatsAppService.sendText(request.lead.contact.phone, buyerReassurance);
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
}
