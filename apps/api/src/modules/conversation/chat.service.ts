import { buyerText, requestsViewing } from '../market/buyer-language';
import { VisitService } from '../visit/visit.service';
import { normalizePhone, resolveUaeProject } from '../market/uae';
import { GuardrailsService, isOptOut, wantsHuman, shouldExtract } from '../guardrails/guardrails.service';
import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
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
  language?: string;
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
    @Inject(forwardRef(() => VisitService)) private readonly visitService: VisitService,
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
    const { tenantId, projectId } = await resolveUaeProject(this.prisma, dto.tenantId, dto.projectId, rawText);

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

    const language = ['en', 'ar', 'hi'].includes(dto.language || '') ? dto.language! : conversation.language || 'en';
    if (language !== conversation.language) await this.prisma.conversation.update({ where: { id: conversation.id }, data: { language } });
    const project = currentLead.project;
    let responseSource = 'LOCAL';
    let qualityFlag: string | undefined;
    const isFirstMessage = conversation.messageCount === 0;
    let reply: string;
    let qualResult: any = null;
    if (isOptOut(rawText)) {
      await this.conversationService.updateState(conversation.id, ConversationState.CLOSED);
      await this.prisma.lead.update({ where: { id: currentLead.id }, data: { status: LeadStatus.LOST } });
      reply = buyerText(language, 'You have been unsubscribed from updates. Thank you!', 'تم إلغاء اشتراكك في التحديثات. شكراً لك.', 'आपको अब अपडेट नहीं भेजे जाएंगे। धन्यवाद।');
    } else if (!conversation.isAgentActive) {
      return { sessionId, conversationId: conversation.id, leadId: currentLead.id, reply: '', state: conversation.state };
    } else if (wantsHuman(rawText)) {
      await this.conversationService.handOff(conversation.id);
      reply = buyerText(language, 'I have passed your conversation to our property consultant, who will assist you personally.', 'حوّلنا محادثتك إلى مستشار عقاري لمساعدتك.', 'आपकी बातचीत एक प्रॉपर्टी सलाहकार को सौंप दी गई है।');
    } else {
      const localReply = language === 'en' ? this.guardrails.localReply(rawText, project?.name || 'our project', isFirstMessage) : undefined;
      const faqReply = language === 'en' && !localReply && projectId ? await this.knowledgeService.findDirectAnswer(projectId, rawText) : undefined;
      if (localReply || faqReply) {
        reply = localReply || `${isFirstMessage ? `I am Priya, the AI sales assistant for ${project?.name || 'our project'}. ` : ''}${faqReply}`;
      } else {
        let visitNotice = '';
        if (requestsViewing(rawText) && projectId) {
          const pending = await this.prisma.visitRequest.findFirst({ where: { leadId: currentLead.id, status: 'PENDING_CONFIRMATION' } });
          if (!pending) await this.visitService.createVisitRequest({ leadId: currentLead.id, projectId });
          visitNotice = '\nA viewing request is pending consultant confirmation; no requested date is confirmed.';
          await this.conversationService.updateState(conversation.id, ConversationState.VISIT_PROPOSAL);
        }
        const history = await this.conversationService.getMessages(conversation.id, 10);
        const conversationHistory = this.guardrails.historyForModel(history.map((m) => ({
          role: m.sender === MessageSender.BUYER ? ('user' as const) : ('assistant' as const), content: m.content,
        })));
        if (shouldExtract(rawText)) {
          qualResult = await this.qualificationService.extractAndScoreFromConversation({ leadId: currentLead.id, messages: conversationHistory });
        }
        const aiResponse = await this.aiService.generateReply({
          language, projectName: project?.name, developerName: project?.tenant?.name,
          reraNumber: project?.reraId || undefined, isFirstMessage,
          knowledgeContext: projectId ? await this.knowledgeService.getContextForProject(projectId) + visitNotice : '',
          qualificationData: (qualResult?.profile?.rawData || currentLead.qualificationProfile?.rawData) as any,
          messages: conversationHistory,
        });
        reply = aiResponse.reply;
        responseSource = aiResponse.responseSource || 'MODEL';
        qualityFlag = aiResponse.qualityFlag;
      }
    }

    // 9. Save Outbound Message
    const outboundMsg = await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.OUTBOUND,
      sender: MessageSender.AI_AGENT,
      contentType: ContentType.TEXT,
      content: reply,
      metadata: { sessionId, status: 'DELIVERED', responseSource, ...(qualityFlag ? { qualityFlag } : {}) },
    });

    // 10. Advance state
    if (!isOptOut(rawText) && !wantsHuman(rawText) && conversation.state === ConversationState.GREETING && !requestsViewing(rawText) && !/\b(visit|viewing|slot)\b/i.test(rawText)) {
      await this.conversationService.updateState(conversation.id, ConversationState.DISCOVERY);
    }

    return {
      sessionId,
      conversationId: conversation.id,
      leadId: currentLead.id,
      reply,
      messageId: outboundMsg.id,
      state: (await this.prisma.conversation.findUnique({ where: { id: conversation.id } }))?.state || conversation.state,
      score: qualResult?.profile?.score || currentLead.qualificationProfile?.score || 'UNQUALIFIED',
    };
  }

  /**
   * Get conversation history for a website visitor session
   */
  async getSessionHistory(sessionId: string) {
    const seedMessage = await this.prisma.message.findFirst({ where: { metadata: { path: ['sessionId'], equals: sessionId } }, select: { conversationId: true } });
    if (!seedMessage) return [];
    const messages = await this.prisma.message.findMany({ where: { conversationId: seedMessage.conversationId }, orderBy: { createdAt: 'asc' } });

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

  private normalizePhone(raw?: string): string { return normalizePhone(raw || ''); }
}
