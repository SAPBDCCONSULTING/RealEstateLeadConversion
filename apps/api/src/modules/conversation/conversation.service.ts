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
    const conversation = await this.prisma.conversation.update({
      where: { id },
      data: {
        isAgentActive: false,
        state: ConversationState.HANDED_OFF,
      },
    });
    const lead = await this.prisma.lead.findUnique({ where: { id: conversation.leadId } });
    if (lead) await this.prisma.auditLog.create({ data: { tenantId: lead.tenantId, entityType: 'Lead', entityId: lead.id, action: 'HUMAN_TAKEOVER', details: { conversationId: id } } });
    return conversation;
  }

  /** Resume conversation with AI agent */
  async resume(id: string) {
    const conversation = await this.prisma.conversation.update({
      where: { id },
      data: {
        isAgentActive: true,
        state: ConversationState.ACTIVE,
      },
    });
    const lead = await this.prisma.lead.findUnique({ where: { id: conversation.leadId } });
    if (lead) await this.prisma.auditLog.create({ data: { tenantId: lead.tenantId, entityType: 'Lead', entityId: lead.id, action: 'AI_RESUMED', details: { conversationId: id } } });
    return conversation;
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
    const take = Number(limit) > 0 ? Math.min(Math.floor(Number(limit)), 100) : 50;
    const messages = await this.prisma.message.findMany({
      where: { conversationId }, orderBy: { createdAt: 'desc' }, take,
    });
    return messages.reverse();
  }

  /**
   * Task 2.11: Salesperson Inbox (FR-6.4)
   * Lists conversations with lead details, assigned rep, latest visit request, and takeover status
   */
  async getInbox(params: {
    tenantId?: string;
    assignedToId?: string;
    status?: string;
    search?: string;
  }) {
    const { tenantId, assignedToId, status, search } = params;

    const where: Prisma.ConversationWhereInput = {
      ...(tenantId && { lead: { tenantId } }),
      ...(assignedToId && { lead: { assignedToId } }),
      ...(status && { state: status as any }),
      ...(search && {
        OR: [
          { lead: { contact: { name: { contains: search, mode: 'insensitive' } } } },
          { lead: { contact: { phone: { contains: search } } } },
          { lead: { project: { name: { contains: search, mode: 'insensitive' } } } },
        ],
      }),
    };

    const conversations = await this.prisma.conversation.findMany({
      where,
      include: {
        lead: {
          include: {
            contact: true,
            project: true,
            assignedTo: true,
            qualificationProfile: true,
            visitRequests: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 50,
    });

    return conversations.map((c) => ({
      id: c.id,
      leadId: c.leadId,
      channel: c.channel,
      state: c.state,
      isAgentActive: c.isAgentActive,
      lastMessageAt: c.lastMessageAt,
      messageCount: c.messageCount,
      contact: {
        name: c.lead.contact.name,
        phone: c.lead.contact.phone,
        email: c.lead.contact.email,
      },
      project: c.lead.project ? { id: c.lead.project.id, name: c.lead.project.name, city: c.lead.project.city } : null,
      assignedTo: c.lead.assignedTo ? { id: c.lead.assignedTo.id, name: c.lead.assignedTo.name, role: c.lead.assignedTo.role } : null,
      qualification: c.lead.qualificationProfile ? {
        score: c.lead.qualificationProfile.score,
        budget: c.lead.qualificationProfile.budget,
        configuration: c.lead.qualificationProfile.configuration,
        completeness: c.lead.qualificationProfile.completeness,
      } : null,
      latestVisit: c.lead.visitRequests?.[0] ? {
        id: c.lead.visitRequests[0].id,
        status: c.lead.visitRequests[0].status,
        requestedSlot: c.lead.visitRequests[0].requestedSlot,
      } : null,
      lastMessage: c.messages?.[0] ? {
        sender: c.messages[0].sender,
        content: c.messages[0].content,
        createdAt: c.messages[0].createdAt,
      } : null,
    }));
  }

  /**
   * Task 2.14: Conversation Transcript Viewer (FR-8.4)
   * Searchable conversation transcripts with quality flags
   */
  async getTranscripts(params: {
    tenantId?: string;
    query?: string;
    flaggedOnly?: boolean;
    limit?: number;
  }) {
    const { tenantId, query, flaggedOnly, limit = 20 } = params;

    const where: Prisma.ConversationWhereInput = {
      ...(tenantId && { lead: { tenantId } }),
      ...(flaggedOnly && {
        OR: [
          { state: ConversationState.HANDED_OFF },
          { isAgentActive: false },
        ],
      }),
      ...(query && {
        OR: [
          { lead: { contact: { name: { contains: query, mode: 'insensitive' } } } },
          { lead: { contact: { phone: { contains: query } } } },
          { messages: { some: { content: { contains: query, mode: 'insensitive' } } } },
        ],
      }),
    };

    return this.prisma.conversation.findMany({
      where,
      include: {
        lead: {
          include: { contact: true, project: true, qualificationProfile: true },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: Number(limit) > 0 ? Math.floor(Number(limit)) : 20,
    });
  }
}
