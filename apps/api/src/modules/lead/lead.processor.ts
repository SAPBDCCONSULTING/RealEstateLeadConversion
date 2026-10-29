import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { LeadService } from './lead.service';
import { ConversationService } from '../conversation/conversation.service';
import { ConversationEngineService } from '../conversation/conversation-engine.service';
import { WhatsAppInboundMessage } from '../whatsapp/whatsapp.service';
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
  ) {
    super();
  }

  async process(job: Job<InboundJobData>): Promise<any> {
    const { inboundMessage, webhookEventId } = job.data;
    this.logger.log(`Processing inbound lead message from ${inboundMessage.from}: "${inboundMessage.text}"`);

    // 1. Resolve Tenant
    let tenantId = inboundMessage.tenantId;
    if (!tenantId) {
      const tenant = await this.prisma.tenant.findFirst();
      if (!tenant) {
        throw new Error('No tenant found in database. Please run seed script first.');
      }
      tenantId = tenant.id;
    }

    // 2. Resolve Project
    let projectId = inboundMessage.projectId;
    if (!projectId) {
      const project = await this.prisma.project.findFirst({ where: { tenantId } });
      projectId = project?.id;
    }

    // 3. Deduplicate / Upsert Contact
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

    // 4. Find or Create Active Lead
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

    // 5. Find or Create Conversation
    const conversation = await this.conversationService.findOrCreate(lead.id, ConversationChannel.WHATSAPP);

    // 6. Record Inbound Message
    await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.INBOUND,
      sender: MessageSender.BUYER,
      contentType: ContentType.TEXT,
      content: inboundMessage.text || '',
      whatsappMessageId: inboundMessage.messageId,
      metadata: { raw: inboundMessage.rawPayload },
    });

    // 7. Update Webhook Event Status
    if (webhookEventId) {
      await this.prisma.webhookEvent.update({
        where: { id: webhookEventId },
        data: { status: 'PROCESSED', processedAt: new Date(), tenantId },
      }).catch((e) => this.logger.warn(`Could not update webhookEvent ${webhookEventId}: ${e?.message}`));
    }

    // 8. Trigger Conversation Engine State Machine
    await this.conversationEngineService.processIncomingMessage({
      leadId: lead.id,
      conversationId: conversation.id,
      inboundText: inboundMessage.text || '',
      senderPhone: inboundMessage.from,
    });

    return { success: true, leadId: lead.id, conversationId: conversation.id };
  }
}
