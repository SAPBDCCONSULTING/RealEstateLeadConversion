import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  ConversationChannel,
  ConversationState,
  MessageDirection,
  MessageSender,
  ContentType,
  Prisma,
} from '@prisma/client';

@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Find or create a conversation for a lead */
  async findOrCreate(leadId: string, channel: ConversationChannel) {
    let conversation = await this.prisma.conversation.findFirst({
      where: { leadId, channel, state: { not: ConversationState.CLOSED } },
    });

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: { leadId, channel, state: ConversationState.GREETING },
      });
    }

    return conversation;
  }

  /** Get conversation by ID with messages */
  async findById(id: string) {
    return this.prisma.conversation.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        lead: { include: { contact: true } },
      },
    });
  }

  /** Add a message to a conversation */
  async addMessage(data: {
    conversationId: string;
    direction: MessageDirection;
    sender: MessageSender;
    contentType?: ContentType;
    content: string;
    metadata?: Record<string, unknown>;
    whatsappMessageId?: string;
  }) {
    const message = await this.prisma.message.create({
      data: {
        conversationId: data.conversationId,
        direction: data.direction,
        sender: data.sender,
        contentType: data.contentType ?? ContentType.TEXT,
        content: data.content,
        metadata: (data.metadata ?? {}) as Prisma.InputJsonValue,
        whatsappMessageId: data.whatsappMessageId,
      },
    });

    // Update conversation counters
    await this.prisma.conversation.update({
      where: { id: data.conversationId },
      data: {
        lastMessageAt: new Date(),
        messageCount: { increment: 1 },
      },
    });

    return message;
  }

  /** Update conversation state */
  async updateState(id: string, state: ConversationState) {
    return this.prisma.conversation.update({
      where: { id },
      data: { state },
    });
  }

  /** Hand off conversation to human */
  async handOff(id: string) {
    return this.prisma.conversation.update({
      where: { id },
      data: {
        isAgentActive: false,
        state: ConversationState.HANDED_OFF,
      },
    });
  }

  /** Resume conversation with AI agent */
  async resume(id: string) {
    return this.prisma.conversation.update({
      where: { id },
      data: {
        isAgentActive: true,
        state: ConversationState.ACTIVE,
      },
    });
  }

  /** Find active conversation by lead contact phone */
  async findByLeadPhone(phone: string) {
    return this.prisma.conversation.findFirst({
      where: {
        lead: {
          contact: { phone },
        },
      },
      include: {
        lead: {
          include: {
            contact: true,
            project: true,
            assignedTo: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  /** Get messages for a conversation */
  async getMessages(conversationId: string, limit = 50) {
    return this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
