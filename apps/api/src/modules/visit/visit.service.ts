import { buyerText } from '../market/buyer-language';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import {
  VisitRequestStatus,
  VisitStatus,
  LeadStatus,
  UserRole,
  BillingEventType,
  BillingEventStatus,
} from '@prisma/client';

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

    const formatDate = (d: Date) => d.toLocaleDateString('en-AE', { timeZone: 'Asia/Dubai', weekday: 'short', month: 'short', day: 'numeric' });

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
        `Slot Requested: ${slotDate.toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}`,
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
      `📅 *Date & Time*: ${scheduledAt.toLocaleString('en-AE', { timeZone: 'Asia/Dubai' })}`,
      `📍 *Location*: ${locationName}`,
      `🗺️ *Map*: ${mapsLink}`,
      `👤 *Your Sales Consultant*: ${repName} (${repPhone})`,
      ``,
      `We will share a reminder 2 hours prior to your visit. See you soon!`,
    ].join('\n');

    await this.whatsAppService.sendText(request.lead.contact.phone, buyerMessage);

    // 5. Schedule Reminders (T-24h, T-2h, and T+2h post check)
    await this.scheduleVisitReminders(visit.id, scheduledAt);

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
      `Hello ${request.lead.contact.name || ''}!`,
      `The requested slot for *${request.project.name}* is currently occupied by another private tour.`,
      `Would another time work for you? Please let us know your preferred morning or afternoon window!`,
    ].join('\n');

    await this.whatsAppService.sendText(request.lead.contact.phone, buyerMessage);
    return { success: true, status: 'declined' };
  }

  /**
   * Schedule automated visit reminders & post-visit check
   */
  async scheduleVisitReminders(visitId: string, scheduledAt: Date) {
    const scheduledTime = scheduledAt.getTime();
    const now = Date.now();

    // Fast test overrides from environment if present
    const test24hSec = this.configService.get<number>('VISIT_REMINDER_24H_SECONDS');
    const test2hSec = this.configService.get<number>('VISIT_REMINDER_2H_SECONDS');
    const testPostCheckSec = this.configService.get<number>('VISIT_POST_CHECK_SECONDS');

    // 1. T-24h Reminder
    const msUntil24h = scheduledTime - 24 * 60 * 60 * 1000 - now;
    const delay24h = test24hSec ? test24hSec * 1000 : msUntil24h;
    if (delay24h > 0) {
      await this.visitQueue.add(
        'visit-reminder-24h',
        { visitId },
        { jobId: `visit_${visitId}_reminder_24h`, delay: delay24h, removeOnComplete: true },
      );
      this.logger.log(`Scheduled T-24h reminder for visit ${visitId} in ${delay24h / 1000}s`);
    }

    // 2. T-2h Reminder
    const msUntil2h = scheduledTime - 2 * 60 * 60 * 1000 - now;
    const delay2h = test2hSec ? test2hSec * 1000 : msUntil2h;
    if (delay2h > 0) {
      await this.visitQueue.add(
        'visit-reminder-2h',
        { visitId },
        { jobId: `visit_${visitId}_reminder_2h`, delay: delay2h, removeOnComplete: true },
      );
      this.logger.log(`Scheduled T-2h reminder for visit ${visitId} in ${delay2h / 1000}s`);
    }

    // 3. T+2h Post-Visit Status Check
    const msPostVisit = scheduledTime + 2 * 60 * 60 * 1000 - now;
    const delayPost = testPostCheckSec ? testPostCheckSec * 1000 : Math.max(msPostVisit, 2000);
    await this.visitQueue.add(
      'visit-post-check',
      { visitId },
      { jobId: `visit_${visitId}_post_check`, delay: delayPost, removeOnComplete: true },
    );
    this.logger.log(`Scheduled post-visit check for visit ${visitId} in ${delayPost / 1000}s`);
  }

  /**
   * Cancel all pending reminder jobs for a visit
   */
  async cancelVisitReminders(visitId: string) {
    try {
      const job24 = await this.visitQueue.getJob(`visit_${visitId}_reminder_24h`);
      if (job24) await job24.remove();

      const job2 = await this.visitQueue.getJob(`visit_${visitId}_reminder_2h`);
      if (job2) await job2.remove();

      const jobPost = await this.visitQueue.getJob(`visit_${visitId}_post_check`);
      if (jobPost) await jobPost.remove();

      this.logger.log(`Cancelled reminder jobs for visit ${visitId}`);
    } catch (err: any) {
      this.logger.warn(`Could not cancel visit reminders: ${err?.message}`);
    }
  }

  /**
   * Send T-24h or T-2h reminder
   */
  async sendVisitReminder(visitId: string, type: '24h' | '2h') {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        lead: { include: { contact: true, conversations: { select: { language: true }, orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } }, take: 1 } } },
        project: true,
        assignedTo: true,
      },
    });

    if (!visit || visit.status === VisitStatus.CANCELLED || visit.status === VisitStatus.COMPLETED) {
      this.logger.log(`Visit ${visitId} is no longer active. Skipping ${type} reminder.`);
      return;
    }

    const buyerName = visit.lead.contact.name || 'there';
    const buyerPhone = visit.lead.contact.phone;
    const projectName = visit.project.name;
    const repName = visit.assignedTo?.name || 'our property executive';
    const repPhone = visit.assignedTo?.phone || 'our site helpline';
    const location = visit.project.location || 'Site Office';
    const mapsLink = `https://maps.google.com/?q=${encodeURIComponent(`${visit.project.name} ${visit.project.city || ''}`)}`;
    const language = visit.lead.conversations[0]?.language;
    const formattedTime = visit.scheduledAt.toLocaleString(buyerText(language, 'en-AE', 'ar-AE', 'hi-IN'), {
      timeZone: 'Asia/Dubai',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    if (type === '24h') {
      const msg = [
        `📅 *Site Visit Reminder (Tomorrow)*`,
        `Hello ${buyerName}! This is a friendly reminder for your scheduled visit to *${projectName}* tomorrow at *${formattedTime}*.`,
        ``,
        `📍 *Location*: ${location}`,
        `👤 *Host*: ${repName} (${repPhone})`,
        ``,
        `If you need to adjust the time, just reply to this message!`,
      ].join('\n');

      await this.whatsAppService.sendText(buyerPhone, buyerText(language, msg,
        `تذكير بزيارتك غداً: ${projectName}، ${formattedTime} بتوقيت دبي. الموقع: ${location} ${mapsLink}. للتواصل: ${repName} ${repPhone}.`,
        `कल आपकी साइट विज़िट है: ${projectName}, ${formattedTime} (दुबई समय)। पता: ${location} ${mapsLink}। संपर्क: ${repName} ${repPhone}।`));
      await this.prisma.visit.update({
        where: { id: visitId },
        data: { status: VisitStatus.REMINDER_SENT },
      });
      this.logger.log(`T-24h reminder sent for visit ${visitId} to ${buyerPhone}`);
    } else if (type === '2h') {
      // Message to Buyer
      const buyerMsg = [
        `🚗 *Your Site Visit is in 2 Hours!*`,
        `We are looking forward to welcoming you at *${projectName}*!`,
        ``,
        `📍 *Address*: ${location}`,
        `🗺️ *Google Maps*: ${mapsLink}`,
        `👤 *On-Site Contact*: ${repName} (${repPhone})`,
        ``,
        `Have a pleasant journey!`,
      ].join('\n');

      await this.whatsAppService.sendText(buyerPhone, buyerText(language, buyerMsg,
        `موعد زيارتك بعد ساعتين: ${projectName}، ${formattedTime} بتوقيت دبي. الموقع: ${location} ${mapsLink}. للتواصل: ${repName} ${repPhone}.`,
        `आपकी साइट विज़िट दो घंटे में है: ${projectName}, ${formattedTime} (दुबई समय)। पता: ${location} ${mapsLink}। संपर्क: ${repName} ${repPhone}।`));

      // Alert to Salesperson
      if (visit.assignedTo?.phone) {
        const salesAlert = [
          `🔔 *BUYER VISITING IN 2 HOURS*`,
          `Lead: *${buyerName}* (${buyerPhone})`,
          `Project: *${projectName}*`,
          `Time: *${formattedTime}*`,
          `Please ensure reception is ready to receive them.`,
        ].join('\n');
        await this.whatsAppService.sendText(visit.assignedTo.phone, salesAlert);
      }
      this.logger.log(`T-2h reminder sent for visit ${visitId}`);
    }
  }

  /**
   * Post-visit check: prompt salesperson to mark COMPLETED or NO_SHOW
   */
  async sendPostVisitCheck(visitId: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });

    if (!visit || visit.status === VisitStatus.COMPLETED || visit.status === VisitStatus.CANCELLED || visit.status === VisitStatus.NO_SHOW) {
      return; // Already resolved
    }

    if (visit.assignedTo?.phone) {
      const checkPrompt = [
        `📋 *SITE VISIT STATUS UPDATE*`,
        `Did the site visit with *${visit.lead.contact.name || 'Buyer'}* (${visit.lead.contact.phone}) for *${visit.project.name}* take place today?`,
        ``,
        `👉 Reply *COMPLETED ${visit.id}* if the visit happened`,
        `👉 Reply *NOSHOW ${visit.id}* if the buyer did not attend`,
      ].join('\n');

      await this.whatsAppService.sendText(visit.assignedTo.phone, checkPrompt);
      this.logger.log(`Sent post-visit check prompt to salesperson for visit ${visitId}`);
    }
  }

  /**
   * Mark visit as COMPLETED by salesperson
   */
  async markVisitCompleted(visitId: string, completedById?: string, feedback?: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });

    if (!visit) throw new Error(`Visit ${visitId} not found`);

    // 1. Update Visit
    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.COMPLETED,
        completedAt: new Date(),
        completedById: completedById || visit.assignedToId,
        feedback: feedback || 'Visit successfully completed',
      },
    });

    // 2. Update Lead Status
    await this.prisma.lead.update({
      where: { id: visit.leadId },
      data: { status: LeadStatus.VISIT_COMPLETED },
    });

    // 3. Create Billable Event
    if (visit.isBillable) {
      await this.prisma.billingEvent.create({
        data: {
          tenantId: visit.project.tenantId,
          visitId: visit.id,
          type: BillingEventType.VISIT_FEE,
          amount: 500, // standard billable visit fee
          currency: 'AED',
          status: BillingEventStatus.PENDING,
        },
      });
      this.logger.log(`Created billable event for visit ${visitId}`);
    }

    // 4. Send Thank-You WhatsApp to Buyer
    const thankYou = [
      `🙏 *Thank You for Visiting ${visit.project.name}!*`,
      `We hope you had a great experience viewing our property today.`,
      `Our sales consultant *${visit.assignedTo?.name || 'our team'}* will share the comprehensive payment schedule and floor plans with you shortly.`,
      `Feel free to reach out anytime if you have any questions!`,
    ].join('\n');

    await this.whatsAppService.sendText(visit.lead.contact.phone, thankYou);
    this.logger.log(`Visit ${visitId} marked COMPLETED.`);

    return { success: true, visitId, status: 'COMPLETED' };
  }

  /**
   * Mark visit as NO_SHOW and trigger rebooking recovery
   */
  async markVisitNoShow(visitId: string, reason?: string) {
    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        lead: { include: { contact: true } },
        project: true,
        assignedTo: true,
      },
    });

    if (!visit) throw new Error(`Visit ${visitId} not found`);

    // 1. Update Visit
    await this.prisma.visit.update({
      where: { id: visitId },
      data: {
        status: VisitStatus.NO_SHOW,
        feedback: reason || 'Buyer did not attend scheduled visit',
      },
    });

    // 2. Automated Recovery WhatsApp to Buyer
    const recoveryMsg = [
      `Hello ${visit.lead.contact.name || ''}!`,
      `We missed you today for your scheduled tour of *${visit.project.name}*!`,
      `We understand that unexpected plans or commitments come up.`,
      ``,
      `Would you like to reschedule for this coming weekend? Simply reply with your preferred day or time and we will gladly arrange it for you.`,
    ].join('\n');

    await this.whatsAppService.sendText(visit.lead.contact.phone, recoveryMsg);
    this.logger.log(`Visit ${visitId} marked NO_SHOW. Automated rebooking message sent.`);

    return { success: true, visitId, status: 'NO_SHOW' };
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
    const { tenantId, status, projectId } = params;
    const page = Number(params.page) > 0 ? Math.floor(Number(params.page)) : 1;
    const pageSize = Number(params.pageSize) > 0 ? Math.floor(Number(params.pageSize)) : 20;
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
