import { buyerText } from '../market/buyer-language';
import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { ConversationService } from '../conversation/conversation.service';
import {
  ConversationState,
  MessageDirection,
  MessageSender,
  ContentType,
} from '@prisma/client';

@Injectable()
export class FollowupService {
  private readonly logger = new Logger(FollowupService.name);
  private readonly step1DelayMs: number;
  private readonly step2DelayMs: number;
  private readonly inMemoryTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly whatsAppService: WhatsAppService,
    @Inject(forwardRef(() => ConversationService))
    private readonly conversationService: ConversationService,
    @InjectQueue('followup-queue') private readonly followupQueue: Queue,
  ) {
    // Allows testing with fast delays e.g. 30 seconds via env FOLLOWUP_STEP1_SECONDS
    const step1Sec = this.configService.get<number>('FOLLOWUP_STEP1_SECONDS', 2 * 60 * 60); // 2 hours default
    const step2Sec = this.configService.get<number>('FOLLOWUP_STEP2_SECONDS', 24 * 60 * 60); // 24 hours default
    this.step1DelayMs = step1Sec * 1000;
    this.step2DelayMs = step2Sec * 1000;
  }

  /**
   * Schedule a delayed follow-up nudge for a conversation
   */
  async scheduleFollowUp(params: {
    conversationId: string;
    leadId: string;
    phone: string;
    step?: number;
  }) {
    const step = params.step || 1;
    const delay = step === 1 ? this.step1DelayMs : this.step2DelayMs;
    const jobId = `followup_${params.conversationId}_step_${step}`;

    // 1. In-memory timer (ensures follow-ups reliably fire in local dev/testing without Redis)
    const existingTimer = this.inMemoryTimers.get(jobId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(async () => {
      this.inMemoryTimers.delete(jobId);
      await this.executeFollowUp({
        conversationId: params.conversationId,
        leadId: params.leadId,
        phone: params.phone,
        step,
      });
    }, delay);
    this.inMemoryTimers.set(jobId, timer);

    this.logger.log(
      `Scheduled Follow-Up Step ${step} for conversation ${params.conversationId} in ${delay / 1000}s`,
    );

    // 2. BullMQ distributed queue (for production multi-server deployments)
    try {
      const jobOp = async () => {
        const existing = await this.followupQueue.getJob(jobId);
        if (existing) {
          await existing.remove();
        }
        await this.followupQueue.add(
          'buyer-followup-nudge',
          {
            conversationId: params.conversationId,
            leadId: params.leadId,
            phone: params.phone,
            step,
            scheduledTime: Date.now(),
          },
          {
            jobId,
            delay,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      };
      // Timeout after 500ms if Redis is offline so we never block
      await Promise.race([
        jobOp(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis offline')), 500)),
      ]);
    } catch {
      // Redis is offline; in-memory timer will handle delivery
    }
  }

  /**
   * Cancel pending follow-ups (called when buyer replies or opts out)
   */
  async cancelFollowUps(conversationId: string) {
    // 1. Cancel in-memory timers
    const t1 = this.inMemoryTimers.get(`followup_${conversationId}_step_1`);
    if (t1) {
      clearTimeout(t1);
      this.inMemoryTimers.delete(`followup_${conversationId}_step_1`);
    }
    const t2 = this.inMemoryTimers.get(`followup_${conversationId}_step_2`);
    if (t2) {
      clearTimeout(t2);
      this.inMemoryTimers.delete(`followup_${conversationId}_step_2`);
    }

    // 2. Cancel BullMQ jobs if Redis is connected
    try {
      const cancelOp = async () => {
        const job1 = await this.followupQueue.getJob(`followup_${conversationId}_step_1`);
        if (job1) await job1.remove();
        const job2 = await this.followupQueue.getJob(`followup_${conversationId}_step_2`);
        if (job2) await job2.remove();
      };
      await Promise.race([
        cancelOp(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis offline')), 500)),
      ]);
    } catch {
      // Redis offline
    }

    this.logger.log(`Cancelled pending follow-ups for conversation ${conversationId}`);
  }

  /**
   * Execute follow-up nudge
   */
  async executeFollowUp(params: {
    conversationId: string;
    leadId: string;
    phone: string;
    step: number;
  }) {
    const { conversationId, leadId, phone, step } = params;

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        lead: {
          include: {
            project: true,
            contact: true,
            qualificationProfile: true,
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!conversation) {
      this.logger.warn(`Conversation ${conversationId} not found for follow-up.`);
      return;
    }

    // Guardrail: Skip if human has taken over or conversation is closed
    if (!conversation.isAgentActive || conversation.state === ConversationState.CLOSED) {
      this.logger.log(`Conversation ${conversationId} is inactive/closed. Skipping follow-up.`);
      return;
    }

    // Check if the buyer has already replied after the scheduled time
    const lastMessage = conversation.messages[0];
    if (lastMessage && lastMessage.direction === MessageDirection.INBOUND) {
      this.logger.log(`Buyer already sent a message recently. Skipping follow-up step ${step}.`);
      return;
    }

    const projectName = conversation.lead.project?.name || 'our luxury residences';
    const buyerName = conversation.lead.contact.name || 'there';
    const config = conversation.lead.qualificationProfile?.configuration || '';

    let nudgeText = '';
    if (step === 1) {
      nudgeText = buyerText(conversation.language, `Hello ${buyerName}! Just following up to see if you had any questions regarding ${projectName}${config ? ` (${config})` : ''}, or if you would like me to share the detailed floor plans and brochure?`, `هل لديك أسئلة عن ${projectName}؟`, `क्या आपको इस प्रोजेक्ट के बारे में और जानकारी चाहिए — ${projectName}?`);
      // Schedule Step 2 after Step 1 is sent
      await this.scheduleFollowUp({
        conversationId,
        leadId,
        phone,
        step: 2,
      });
    } else {
      nudgeText = buyerText(conversation.language, `Hi ${buyerName}! We are arranging private site walkthroughs for ${projectName} this coming weekend. Would you like me to reserve a priority visitor slot for you?`, `هل ترغب في حجز موعد لزيارة ${projectName}؟`, `क्या आप इस प्रोजेक्ट को देखने का समय तय करना चाहेंगे — ${projectName}?`);
    }

    // Save outbound message to conversation history
    await this.conversationService.addMessage({
      conversationId,
      direction: MessageDirection.OUTBOUND,
      sender: MessageSender.AI_AGENT,
      contentType: ContentType.TEXT,
      content: nudgeText,
      metadata: { type: 'FOLLOW_UP_NUDGE', step },
    });

    // Send WhatsApp outbound message
    await this.whatsAppService.sendText(phone, nudgeText);
    this.logger.log(`Delivered Follow-Up Step ${step} to ${phone}`);
  }
}
