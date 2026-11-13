import { GuardrailsService, isOptOut, wantsHuman, shouldExtract } from '../guardrails/guardrails.service';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { ConversationService } from './conversation.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { AIService } from '../ai/ai.service';
import { QualificationService } from '../qualification/qualification.service';
import {
  ConversationChannel,
  ConversationState,
  MessageDirection,
  MessageSender,
  ContentType,
  LeadSource,
  LeadStatus,
} from '@prisma/client';

export interface SendChatMessageDto {
  sessionId?: string;
  message: string;
  name?: string;
  phone?: string;
  email?: string;
  projectId?: string;
  tenantId?: string;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly guardrails: GuardrailsService,
    private readonly conversationService: ConversationService,
    private readonly knowledgeService: KnowledgeService,
    private readonly aiService: AIService,
    private readonly qualificationService: QualificationService,
  ) {}

  /**
   * Process a real-time message from the website chat widget (FR-1.3)
   */
  async processWidgetMessage(dto: SendChatMessageDto) {
    const sessionId = typeof dto.sessionId === 'string' && dto.sessionId.length <= 128
      ? dto.sessionId : `web_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const key = JSON.stringify(['web', dto.tenantId, dto.phone ? this.normalizePhone(dto.phone) : sessionId]);
    const guarded = await this.guardrails.run(key, dto.message, () => this.processAcceptedMessage({ ...dto, sessionId }), JSON.stringify([dto.projectId, sessionId]));
    return guarded.result || { sessionId, reply: guarded.reply, state: 'GUARDRAIL' };
  }

  private async processAcceptedMessage(dto: SendChatMessageDto & { sessionId: string }) {
    const rawText = dto.message.trim();
    const sessionId = dto.sessionId;

    // 1. Resolve Tenant & Project (Multi-tenant support)
    let tenantId = dto.tenantId;
    let projectId = dto.projectId;

    if (projectId && !tenantId) {
      const proj = await this.prisma.project.findUnique({ where: { id: projectId } });
      if (proj) {
        tenantId = proj.tenantId;
      }
    }

    if (!tenantId) {
      const lowerText = rawText.toLowerCase();
      if (lowerText.includes('delhi') || lowerText.includes('midtown') || lowerText.includes('moti nagar') || lowerText.includes('dlf')) {
        const delhiTenant = await this.prisma.tenant.findUnique({ where: { slug: 'dlf-delhi' } });
        if (delhiTenant) tenantId = delhiTenant.id;
      } else if (lowerText.includes('gurgaon') || lowerText.includes('gurugram') || lowerText.includes('signature') || lowerText.includes('79b')) {
        const ggmTenant = await this.prisma.tenant.findUnique({ where: { slug: 'signature-global' } });
        if (ggmTenant) tenantId = ggmTenant.id;
      }
    }

    if (!tenantId) {
      const tenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: 'asc' } });
      if (!tenant) throw new Error('No tenant configured');
      tenantId = tenant.id;
    }

    if (!projectId) {
      const project = await this.prisma.project.findFirst({ where: { tenantId } });
      projectId = project?.id;
    }

    // 2. Resolve Contact & Lead
    const phone = dto.phone ? this.normalizePhone(dto.phone) : `web:${sessionId}`;
    
    const contact = await this.prisma.contact.upsert({
      where: {
        tenantId_phone: { tenantId, phone },
      },
      create: {
        tenantId,
        phone,
        name: dto.name || 'Website Visitor',
        email: dto.email,
        source: 'WEBSITE',
      },
      update: {
        name: dto.name || undefined,
        email: dto.email || undefined,
      },
    });

    const existingLead = await this.prisma.lead.findFirst({
      where: {
        tenantId,
        contactId: contact.id,
        ...(projectId && { projectId }),
      },
      include: {
        project: { include: { tenant: true } },
        qualificationProfile: true,
      },
    });

    const currentLead = existingLead || (await this.prisma.lead.create({
      data: {
        tenantId,
        contactId: contact.id,
        projectId,
        source: LeadSource.WEBSITE,
        sourceDetail: { channel: 'website_widget', sessionId },
        status: LeadStatus.NEW,
      },
      include: {
        project: { include: { tenant: true } },
        qualificationProfile: true,
      },
    }));

    // 3. Find or Create Website Conversation
    const conversation = await this.conversationService.findOrCreate(
      currentLead.id,
      ConversationChannel.WEBSITE_CHAT,
    );

    // 4. Save Inbound Visitor Message
    await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.INBOUND,
      sender: MessageSender.BUYER,
      contentType: ContentType.TEXT,
      content: rawText,
      metadata: { sessionId },
    });

    const project = currentLead.project;
    const isFirstMessage = conversation.messageCount === 0;
    let reply: string;
    let qualResult: any = null;
    if (isOptOut(rawText)) {
      await this.conversationService.updateState(conversation.id, ConversationState.CLOSED);
      await this.prisma.lead.update({ where: { id: currentLead.id }, data: { status: LeadStatus.LOST } });
      reply = 'You have been unsubscribed from updates. Thank you!';
    } else if (!conversation.isAgentActive) {
      return { sessionId, conversationId: conversation.id, leadId: currentLead.id, reply: '', state: conversation.state };
    } else if (wantsHuman(rawText)) {
      await this.conversationService.handOff(conversation.id);
      reply = 'I have passed your conversation to our property consultant, who will assist you personally.';
    } else {
      const localReply = this.guardrails.localReply(rawText, project?.name || 'our project', isFirstMessage);
      const faqReply = !localReply && projectId ? await this.knowledgeService.findDirectAnswer(projectId, rawText) : undefined;
      if (localReply || faqReply) {
        reply = localReply || `${isFirstMessage ? `I am Priya, the AI sales assistant for ${project?.name || 'our project'}. ` : ''}${faqReply}`;
      } else {
        const history = await this.conversationService.getMessages(conversation.id, 10);
        const conversationHistory = this.guardrails.historyForModel(history.map((m) => ({
          role: m.sender === MessageSender.BUYER ? ('user' as const) : ('assistant' as const), content: m.content,
        })));
        if (shouldExtract(rawText)) {
          qualResult = await this.qualificationService.extractAndScoreFromConversation({ leadId: currentLead.id, messages: conversationHistory });
        }
        const aiResponse = await this.aiService.generateReply({
          projectName: project?.name, developerName: project?.tenant?.name,
          reraNumber: project?.reraId || undefined, isFirstMessage,
          knowledgeContext: projectId ? await this.knowledgeService.getContextForProject(projectId) : '',
          qualificationData: (qualResult?.profile?.rawData || currentLead.qualificationProfile?.rawData) as any,
          messages: conversationHistory,
        });
        reply = aiResponse.reply;
      }
    }

    // 9. Save Outbound Message
    const outboundMsg = await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.OUTBOUND,
      sender: MessageSender.AI_AGENT,
      contentType: ContentType.TEXT,
      content: reply,
      metadata: { sessionId, status: 'DELIVERED' },
    });

    // 10. Advance state
    if (!isOptOut(rawText) && !wantsHuman(rawText) && conversation.state === ConversationState.GREETING) {
      await this.conversationService.updateState(conversation.id, ConversationState.DISCOVERY);
    }

    return {
      sessionId,
      conversationId: conversation.id,
      leadId: currentLead.id,
      reply,
      messageId: outboundMsg.id,
      state: conversation.state,
      score: qualResult?.profile?.score || currentLead.qualificationProfile?.score || 'UNQUALIFIED',
    };
  }

  /**
   * Get conversation history for a website visitor session
   */
  async getSessionHistory(sessionId: string) {
    const messages = await this.prisma.message.findMany({
      where: {
        metadata: {
          path: ['sessionId'],
          equals: sessionId,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      direction: m.direction,
      content: m.content,
      createdAt: m.createdAt,
    }));
  }

  /**
   * Update visitor contact info from widget form
   */
  async updateVisitorContact(sessionId: string, data: { name?: string; phone?: string; email?: string }) {
    const lead = await this.prisma.lead.findFirst({
      where: {
        sourceDetail: {
          path: ['sessionId'],
          equals: sessionId,
        },
      },
      include: { contact: true },
    });

    if (!lead) {
      return { success: false, error: 'Session not found' };
    }

    const cleanPhone = data.phone ? this.normalizePhone(data.phone) : undefined;

    await this.prisma.contact.update({
      where: { id: lead.contactId },
      data: {
        name: data.name || undefined,
        phone: cleanPhone || undefined,
        email: data.email || undefined,
      },
    });

    return { success: true, leadId: lead.id, contactId: lead.contactId };
  }

  private normalizePhone(raw?: string): string {
    if (!raw) return '+919999900000';
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      return `+91${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+${digits}`;
    }
    return raw.startsWith('+') ? raw : `+${digits}`;
  }
}
