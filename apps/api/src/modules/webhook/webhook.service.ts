import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { WebhookEventStatus, Prisma } from '@prisma/client';

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Store a raw webhook event */
  async storeEvent(source: string, rawPayload: Record<string, unknown>, tenantId?: string) {
    return this.prisma.webhookEvent.create({
      data: {
        tenantId,
        source,
        rawPayload: rawPayload as Prisma.InputJsonValue,
        status: WebhookEventStatus.RECEIVED,
      },
    });
  }

  /** Mark event as processed */
  async markProcessed(eventId: string) {
    return this.prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: WebhookEventStatus.PROCESSED,
        processedAt: new Date(),
      },
    });
  }

  /** Mark event as failed */
  async markFailed(eventId: string, errorMessage: string) {
    return this.prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: WebhookEventStatus.FAILED,
        errorMessage,
      },
    });
  }

  /** Process Meta Ads lead form webhook */
  async processMetaAdsWebhook(_payload: Record<string, unknown>) {
    this.logger.log('[STUB] Processing Meta Ads webhook');
    // TODO: Extract lead data from Meta Ads payload
    // TODO: Create lead via LeadService
    return { processed: false, message: 'Stub — not implemented yet' };
  }

  /** Process Google Forms webhook */
  async processGoogleFormsWebhook(_payload: Record<string, unknown>) {
    this.logger.log('[STUB] Processing Google Forms webhook');
    // TODO: Extract lead data from Google Forms payload
    // TODO: Create lead via LeadService
    return { processed: false, message: 'Stub — not implemented yet' };
  }

  /** Get recent webhook events */
  async getRecentEvents(limit = 50) {
    return this.prisma.webhookEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
