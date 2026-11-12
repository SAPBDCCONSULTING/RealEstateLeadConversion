import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { LeadService } from './lead.service';
import { ConversationService } from '../conversation/conversation.service';
import { ConversationEngineService } from '../conversation/conversation-engine.service';
import { VisitService } from '../visit/visit.service';
import { WhatsAppService, WhatsAppInboundMessage } from '../whatsapp/whatsapp.service';
import { ConversationChannel, MessageDirection, MessageSender, ContentType, LeadSource } from '@prisma/client';

export interface InboundJobData {
  inboundMessage: WhatsAppInboundMessage;
  webhookEventId?: string;
}

@Processor('lead-processing')
export class LeadProcessor extends WorkerHost {
  private readonly logger = new Logger(LeadProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leadService: LeadService,
    private readonly conversationService: ConversationService,
    private readonly conversationEngineService: ConversationEngineService,
    private readonly visitService: VisitService,
    private readonly whatsAppService: WhatsAppService,
  ) {
    super();
  }

  async process(job: Job<InboundJobData>): Promise<any> {
    const { inboundMessage, webhookEventId } = job.data;
    return this.processInboundMessage(inboundMessage, webhookEventId);
  }

  async processInboundMessage(inboundMessage: WhatsAppInboundMessage, webhookEventId?: string): Promise<any> {
    const rawText = (inboundMessage.text || '').trim();
    this.logger.log(`Processing inbound WhatsApp message from ${inboundMessage.from}: "${rawText}"`);

    // 1. Salesperson Action Command Check (CONFIRM / DECLINE / TAKEOVER / RESUME / COMPLETED / NOSHOW)
    const upperText = rawText.toUpperCase();
    if (
      upperText.startsWith('CONFIRM ') ||
      upperText.startsWith('DECLINE ') ||
      upperText.startsWith('TAKEOVER ') ||
      upperText.startsWith('PAUSE ') ||
      upperText.startsWith('RESUME ') ||
      upperText.startsWith('COMPLETED ') ||
      upperText.startsWith('NOSHOW ')
    ) {
      const parts = rawText.split(/\s+/);
      const action = parts[0].toUpperCase();
      const targetParam = parts[1];

      if (targetParam) {
        if (action === 'CONFIRM') {
          try {
            await this.visitService.confirmVisitRequest(targetParam);
            await this.whatsAppService.sendText(
              inboundMessage.from,
              `✅ Site visit request (${targetParam}) confirmed. The buyer has been notified with property directions.`,
            );
            return { action: 'confirmed', targetRequestId: targetParam };
          } catch (err: any) {
            this.logger.error(`Failed to confirm visit via text: ${err?.message}`);
          }
        } else if (action === 'DECLINE') {
          try {
            const reason = parts.slice(2).join(' ') || 'Salesperson unavailable';
            await this.visitService.declineVisitRequest(targetParam, reason);
            await this.whatsAppService.sendText(
              inboundMessage.from,
              `❌ Site visit request (${targetParam}) marked declined.`,
            );
            return { action: 'declined', targetRequestId: targetParam };
          } catch (err: any) {
            this.logger.error(`Failed to decline visit via text: ${err?.message}`);
          }
        } else if (action === 'TAKEOVER' || action === 'PAUSE') {
          try {
            const conv = await this.conversationService.findByLeadPhone(targetParam);
            if (conv) {
              await this.conversationService.handOff(conv.id);
              await this.whatsAppService.sendText(
                inboundMessage.from,
                `🤖 AI agent paused for ${conv.lead.contact.name || targetParam} (${targetParam}). You are now chatting directly. Reply "RESUME ${targetParam}" to re-enable AI.`,
              );
              return { action: 'takeover', targetPhone: targetParam };
            } else {
              await this.whatsAppService.sendText(
                inboundMessage.from,
                `⚠️ No active lead found with phone: ${targetParam}`,
              );
            }
          } catch (err: any) {
            this.logger.error(`Failed to take over conversation: ${err?.message}`);
          }
        } else if (action === 'RESUME') {
          try {
            const conv = await this.conversationService.findByLeadPhone(targetParam);
            if (conv) {
              await this.conversationService.resume(conv.id);
              await this.whatsAppService.sendText(
                inboundMessage.from,
                `🤖 AI agent resumed for ${conv.lead.contact.name || targetParam} (${targetParam}). Automated replies are active.`,
              );
              return { action: 'resume', targetPhone: targetParam };
            } else {
              await this.whatsAppService.sendText(
                inboundMessage.from,
                `⚠️ No active lead found with phone: ${targetParam}`,
              );
            }
          } catch (err: any) {
            this.logger.error(`Failed to resume conversation: ${err?.message}`);
          }
        } else if (action === 'COMPLETED') {
          try {
            await this.visitService.markVisitCompleted(targetParam);
            await this.whatsAppService.sendText(
              inboundMessage.from,
              `✅ Visit (${targetParam}) marked COMPLETED. Thank-you note sent to buyer and billing event recorded.`,
            );
            return { action: 'visit_completed', visitId: targetParam };
          } catch (err: any) {
            this.logger.error(`Failed to mark visit completed: ${err?.message}`);
          }
        } else if (action === 'NOSHOW') {
          try {
            const reason = parts.slice(2).join(' ') || 'Buyer did not attend';
            await this.visitService.markVisitNoShow(targetParam, reason);
            await this.whatsAppService.sendText(
              inboundMessage.from,
              `⚠️ Visit (${targetParam}) marked NO_SHOW. Automated rebooking message sent to buyer.`,
            );
            return { action: 'visit_noshow', visitId: targetParam };
          } catch (err: any) {
            this.logger.error(`Failed to mark visit no-show: ${err?.message}`);
          }
        }
      }
    }

    // 2. Resolve Tenant & Project (Multi-tenant support)
    let tenantId = inboundMessage.tenantId;
    let projectId = inboundMessage.projectId;

    if (projectId && !tenantId) {
      const proj = await this.prisma.project.findUnique({ where: { id: projectId } });
      if (proj) tenantId = proj.tenantId;
    }

    if (!tenantId) {
      const lower = rawText.toLowerCase();
      if (lower.includes('delhi') || lower.includes('midtown') || lower.includes('moti nagar') || lower.includes('dlf')) {
        const delhi = await this.prisma.tenant.findUnique({ where: { slug: 'dlf-delhi' } });
        if (delhi) tenantId = delhi.id;
      } else if (lower.includes('gurgaon') || lower.includes('gurugram') || lower.includes('signature') || lower.includes('79b')) {
        const ggm = await this.prisma.tenant.findUnique({ where: { slug: 'signature-global' } });
        if (ggm) tenantId = ggm.id;
      }
    }

    if (!tenantId) {
      const tenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: 'asc' } });
      if (!tenant) {
        throw new Error('No tenant found in database. Please run seed script first.');
      }
      tenantId = tenant.id;
    }

    // 3. Resolve Project
    if (!projectId) {
      const project = await this.prisma.project.findFirst({ where: { tenantId } });
      projectId = project?.id;
    }

    // 4. Deduplicate / Upsert Contact
    const contact = await this.prisma.contact.upsert({
      where: {
        tenantId_phone: { tenantId, phone: inboundMessage.from },
      },
      create: {
        tenantId,
        phone: inboundMessage.from,
        name: inboundMessage.senderName,
        source: 'WHATSAPP',
      },
      update: {
        name: inboundMessage.senderName || undefined,
      },
    });

    // 5. Find or Create Active Lead
    let lead = await this.prisma.lead.findFirst({
      where: {
        tenantId,
        contactId: contact.id,
        ...(projectId && { projectId }),
      },
    });

    if (!lead) {
      lead = await this.leadService.createLead({
        tenantId,
        phone: inboundMessage.from,
        name: inboundMessage.senderName,
        source: LeadSource.WHATSAPP,
        projectId,
        sourceDetail: { channel: 'whatsapp', initialMessageId: inboundMessage.messageId },
      });
      this.logger.log(`Created new lead ${lead.id} for contact ${contact.phone}`);
    }

    // 6. Find or Create Conversation
    const conversation = await this.conversationService.findOrCreate(lead.id, ConversationChannel.WHATSAPP);

    // 7. Record Inbound Message
    await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.INBOUND,
      sender: MessageSender.BUYER,
      contentType: ContentType.TEXT,
      content: rawText,
      whatsappMessageId: inboundMessage.messageId,
      metadata: { raw: inboundMessage.rawPayload },
    });

    // 8. Update Webhook Event Status
    if (webhookEventId) {
      await this.prisma.webhookEvent.update({
        where: { id: webhookEventId },
        data: { status: 'PROCESSED', processedAt: new Date(), tenantId },
      }).catch((e) => this.logger.warn(`Could not update webhookEvent ${webhookEventId}: ${e?.message}`));
    }

    // 9. Trigger Conversation Engine State Machine
    await this.conversationEngineService.processIncomingMessage({
      leadId: lead.id,
      conversationId: conversation.id,
      inboundText: rawText,
      senderPhone: inboundMessage.from,
    });

    return { success: true, leadId: lead.id, conversationId: conversation.id };
  }
}
