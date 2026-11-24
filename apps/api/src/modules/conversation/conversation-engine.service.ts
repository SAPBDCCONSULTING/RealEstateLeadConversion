import { buyerText, requestsViewing } from '../market/buyer-language';
import { GuardrailsService, shouldExtract, isOptOut, wantsHuman } from '../guardrails/guardrails.service';
import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { AIService } from '../ai/ai.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { ConversationService } from './conversation.service';
import { QualificationService } from '../qualification/qualification.service';
import { VisitService } from '../visit/visit.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { FollowupService } from '../followup/followup.service';
import {
  ConversationState,
  MessageDirection,
  MessageSender,
  ContentType,
  VisitRequestStatus,
  VisitStatus,
  LeadStatus,
  UserRole,
} from '@prisma/client';

@Injectable()
export class ConversationEngineService {
  private readonly logger = new Logger(ConversationEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly guardrails: GuardrailsService,
    private readonly aiService: AIService,
    private readonly knowledgeService: KnowledgeService,
    private readonly conversationService: ConversationService,
    private readonly qualificationService: QualificationService,
    private readonly whatsAppService: WhatsAppService,
    @Inject(forwardRef(() => VisitService))
    private readonly visitService: VisitService,
    @Inject(forwardRef(() => FollowupService))
    private readonly followupService: FollowupService,
    @InjectQueue('whatsapp-outbound') private readonly outboundQueue: Queue,
  ) {}

  /**
   * Main entry point to process an incoming buyer message
   */
  async processIncomingMessage(params: {
    leadId: string;
    conversationId: string;
    inboundText: string;
    senderPhone: string;
  }): Promise<void> {
    const { leadId, conversationId, inboundText, senderPhone } = params;

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        lead: {
          include: {
            project: { include: { tenant: true } },
            contact: true,
            assignedTo: true,
            qualificationProfile: true,
          },
        },
      },
    });

    if (!conversation) {
      this.logger.error(`Conversation not found for ID: ${conversationId}`);
      return;
    }

    if (!conversation.isAgentActive) return;
    const key = JSON.stringify(['whatsapp', conversation.lead.tenantId, senderPhone.replace(/\D/g, '')]);
    const guarded = await this.guardrails.run(key, inboundText, () => this.processAcceptedMessage(params), conversationId);
    if (guarded.reply) await this.dispatchReply(conversationId, senderPhone, guarded.reply);
    else if (guarded.duplicate && guarded.result) await this.dispatchReply(conversationId, senderPhone, guarded.result);
  }

  private async processAcceptedMessage(params: { leadId: string; conversationId: string; inboundText: string; senderPhone: string }): Promise<string | undefined> {
    const { leadId, conversationId, inboundText, senderPhone } = params;
    // Refresh after waiting for earlier turns so a handoff cannot race a queued message.
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { lead: { include: { project: { include: { tenant: true } }, contact: true, assignedTo: true, qualificationProfile: true } } },
    });
    if (!conversation) return;
    // 1. Guardrail: Human Takeover Check
    if (!conversation.isAgentActive) {
      this.logger.log(`Conversation ${conversationId} is currently handed off to human. AI is silent.`);
      return;
    }

    // Cancel any pending follow-up nudges since buyer replied
    await this.followupService.cancelFollowUps(conversationId);

    const lower = inboundText.trim().toLowerCase();
    const requestedLanguage = /^(arabic|العربية)$/i.test(lower) ? 'ar' : /^(hindi|हिन्दी|हिंदी)$/i.test(lower) ? 'hi' : /^english$/i.test(lower) ? 'en' : undefined;
    if (requestedLanguage) { conversation.language = requestedLanguage; await this.prisma.conversation.update({ where: { id: conversationId }, data: { language: requestedLanguage } }); }


    // 2. Guardrail: Opt-Out / DND Handling (FR-5.3)
    if (this.isOptOutIntent(lower)) {
      this.logger.log(`Opt-out detected from ${senderPhone}. Closing conversation & cancelling jobs.`);
      await this.conversationService.updateState(conversationId, ConversationState.CLOSED);
      await this.prisma.lead.update({
        where: { id: leadId },
        data: { status: LeadStatus.LOST },
      });

      // Cancel any active visit reminders
      const activeVisit = await this.prisma.visit.findFirst({
        where: { leadId, status: { in: [VisitStatus.UPCOMING, VisitStatus.REMINDER_SENT] } },
      });
      if (activeVisit) {
        await this.visitService.cancelVisitReminders(activeVisit.id);
      }

      const optOutReply = buyerText(conversation.language, 'You have been unsubscribed from updates. If you ever wish to reconnect, simply send us a message anytime. Thank you!', 'تم إلغاء اشتراكك في التحديثات. شكراً لك.', 'आपको अब अपडेट नहीं भेजे जाएंगे। धन्यवाद।');
      await this.dispatchReply(conversationId, senderPhone, optOutReply);
      return optOutReply;
    }

    // 3. Guardrail: Auto-Escalation & Human Request (FR-6.6)
    if (this.isEscalationIntent(lower)) {
      this.logger.log(`Escalation to human requested by ${senderPhone}.`);
      await this.conversationService.handOff(conversationId);

      // Alert Salesperson via WhatsApp
      const rep = conversation.lead.assignedTo || await this.prisma.user.findFirst({
        where: {
          tenantId: conversation.lead.tenantId,
          role: { in: [UserRole.SALES_EXECUTIVE, UserRole.SALES_MANAGER] },
          isActive: true,
        },
      });

      if (rep?.phone) {
        const buyerName = conversation.lead.contact.name || 'Buyer';
        const qual = conversation.lead.qualificationProfile;
        const alertMsg = [
          `🚨 *URGENT LEAD ESCALATION*`,
          `Lead: *${buyerName}* (${senderPhone})`,
          `Project: *${conversation.lead.project?.name || 'General Inquiry'}*`,
          `Score: ${qual?.score || 'WARM'} (Budget: ${qual?.budget || 'N/A'}, Config: ${qual?.configuration || 'N/A'})`,
          `Trigger Message: "${inboundText}"`,
          ``,
          `👉 Reply *TAKEOVER ${senderPhone}* to pause the AI and take over direct chatting.`,
        ].join('\n');
        await this.whatsAppService.sendText(rep.phone, alertMsg);
      }

      const escalationReply = buyerText(conversation.language, "I understand. I have notified our dedicated property consultant right away. They will reach out to you shortly to assist you personally.", 'حوّلنا محادثتك إلى مستشار عقاري لمساعدتك.', 'आपकी बातचीत एक प्रॉपर्टी सलाहकार को सौंप दी गई है।');
      await this.dispatchReply(conversationId, senderPhone, escalationReply);
      return escalationReply;
    }

    const localReply = conversation.language === 'en' || !conversation.language ? this.guardrails.localReply(inboundText, conversation.lead.project?.name || 'our project', conversation.messageCount <= 1) : undefined;
    const faqReply = (!conversation.language || conversation.language === 'en') && !localReply && conversation.lead.projectId
      ? await this.knowledgeService.findDirectAnswer(conversation.lead.projectId, inboundText) : undefined;
    if (localReply || faqReply) {
      const reply = localReply || `${conversation.messageCount <= 1 ? `I am Priya, the AI sales assistant for ${conversation.lead.project?.name || 'our project'}. ` : ''}${faqReply}`;
      await this.dispatchReply(conversationId, senderPhone, reply);
      return reply;
    }

    // 4. Retrieve Grounded Project Knowledge Base
    const projectId = conversation.lead.projectId;
    let knowledgeContext = '';
    if (projectId) {
      knowledgeContext = await this.knowledgeService.getContextForProject(projectId);
    }

    // 5. Build Conversation History Context
    const pastMessages = await this.conversationService.getMessages(conversationId, 10);
    const history = this.guardrails.historyForModel(pastMessages
      .map((m) => ({
        role: m.sender === MessageSender.BUYER ? ('user' as const) : ('assistant' as const),
        content: m.content,
      })));

    // 6. Qualification Engine: Extract structured profile and score lead
    const qualResult = shouldExtract(inboundText)
      ? await this.qualificationService.extractAndScoreFromConversation({ leadId, messages: history })
      : null;

    // 7. State Machine: Advance State
    const nextState = this.determineNextState(conversation.state, lower);
    if (nextState !== conversation.state) {
      await this.conversationService.updateState(conversationId, nextState);
    }

    // 8. Site Visit Intent Detection & Triggering (Sprint 2)
    let visitBookedNotice = '';
    if (this.isVisitBookingIntent(lower) && projectId) {
      const existingPending = await this.prisma.visitRequest.findFirst({
        where: { leadId, status: VisitRequestStatus.PENDING_CONFIRMATION },
      });

      if (!existingPending) {
        try {
          const req = await this.visitService.createVisitRequest({
            leadId,
            projectId,
          });
          visitBookedNotice = `\n\n[SYSTEM NOTICE: A site visit request (ID: ${req.id}) has been created and sent to our on-ground team. Reassure the buyer that their request is logged and confirmation details will arrive shortly.]`;
          this.logger.log(`Automatically triggered site visit request ${req.id} for lead ${leadId}`);
        } catch (err: any) {
          this.logger.warn(`Could not trigger visit request: ${err?.message}`);
        }
      }
    }

    // 9. Mandatory AI Disclosure (First message check)
    const isFirstMessage = conversation.messageCount <= 1;

    // 10. Generate AI Reply
    const project = conversation.lead.project;
    const aiResponse = await this.aiService.generateReply({
      language: conversation.language,
      projectName: project?.name || 'our luxury residential community',
      developerName: project?.tenant?.name || 'the developer',
      reraNumber: project?.reraId || undefined,
      isFirstMessage,
      knowledgeContext: knowledgeContext + visitBookedNotice,
      qualificationData: (qualResult?.profile?.rawData || conversation.lead.qualificationProfile?.rawData) as any,
      messages: history,
    });

    // 11. Dispatch Outbound Reply
    await this.dispatchReply(conversationId, senderPhone, aiResponse.reply, { responseSource: aiResponse.responseSource, qualityFlag: aiResponse.qualityFlag });

    // 12. Schedule Automated Follow-up Nudge for Silent Buyer (FR-5.1)
    await this.followupService.scheduleFollowUp({
      conversationId,
      leadId,
      phone: senderPhone,
      step: 1,
    });
    return aiResponse.reply;
  }

  /**
   * Creates outbound message in DB and enqueues to outbound WhatsApp queue
   */
  private async dispatchReply(conversationId: string, toPhone: string, text: string, quality: Record<string, unknown> = {}) {
    const outboundMsg = await this.conversationService.addMessage({
      conversationId,
      direction: MessageDirection.OUTBOUND,
      sender: MessageSender.AI_AGENT,
      contentType: ContentType.TEXT,
      content: text,
      metadata: { status: 'QUEUED_FOR_DELIVERY', ...JSON.parse(JSON.stringify(quality)) },
    });

    try {
      const queueOp = this.outboundQueue.add(
        'send-whatsapp-text',
        {
          to: toPhone,
          text,
          conversationId,
          messageId: outboundMsg.id,
        },
        {
          removeOnComplete: 100,
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
        },
      );
      await Promise.race([
        queueOp,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis outbound offline')), 500)),
      ]);
    } catch {
      // Offline fallback: Send directly via WhatsAppService so simulator and direct sends work even without Redis
      await this.whatsAppService.sendText(toPhone, text);
    }
  }

  private isOptOutIntent(text: string): boolean {
    return isOptOut(text);
  }

  private isEscalationIntent(text: string): boolean {
    return wantsHuman(text);
  }

  private isVisitBookingIntent(text: string): boolean {
    if (requestsViewing(text)) return true;
    const triggers = [
      'site visit', 'schedule visit', 'confirm visit', 'tomorrow works', 'saturday 11', 'sunday 11',
      'i want to visit', 'can i visit', 'visit this week', 'book slot', 'slot confirm', 'book visit',
      'schedule a visit', 'book a site visit', 'schedule a site visit', 'visit tomorrow'
    ];
    if (triggers.some((t) => text.includes(t))) return true;
    return /(schedule|book|plan|request).*(visit|slot)/i.test(text);
  }

  private determineNextState(currentState: ConversationState, text: string): ConversationState {
    if (this.isVisitBookingIntent(text) || text.includes('visit') || text.includes('dekhna') || text.includes('slot')) {
      return ConversationState.VISIT_PROPOSAL;
    }

    if (text.includes('2bhk') || text.includes('3bhk') || text.includes('bhk') || text.includes('budget') || text.includes('aed') || text.includes('bedroom') || text.includes('studio')) {
      return ConversationState.QUALIFYING;
    }

    if (text.includes('where') || text.includes('location') || text.includes('amenities') || text.includes('price') || text.includes('possession')) {
      return ConversationState.PROPERTY_DISCUSSION;
    }

    if (currentState === ConversationState.GREETING) {
      return ConversationState.DISCOVERY;
    }

    return currentState;
  }
}
