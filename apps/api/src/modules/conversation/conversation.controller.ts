import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { Controller, Get, Post, Patch, Param, Body, Query, BadRequestException } from '@nestjs/common';
import { ConversationService } from './conversation.service';

@Controller('conversations')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService, private readonly whatsAppService: WhatsAppService) {}

  @Get('inbox')
  async getInbox(
    @Query('tenantId') tenantId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.conversationService.getInbox({ tenantId, assignedToId, status, search });
  }

  @Get('transcripts')
  async getTranscripts(
    @Query('tenantId') tenantId?: string,
    @Query('query') query?: string,
    @Query('flaggedOnly') flaggedOnly?: string,
    @Query('limit') limit?: string,
  ) {
    return this.conversationService.getTranscripts({
      tenantId,
      query,
      flaggedOnly: flaggedOnly === 'true',
      limit: Number(limit) > 0 ? Math.floor(Number(limit)) : 50,
    });
  }

  @Post()
  async findOrCreate(
    @Body() body: { leadId: string; channel: string },
  ) {
    return this.conversationService.findOrCreate(body.leadId, body.channel as any);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.conversationService.findById(id);
  }

  @Get(':id/messages')
  async getMessages(
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.conversationService.getMessages(id, limit ? Number(limit) : 50);
  }

  @Post(':id/messages')
  async addMessage(
    @Param('id') id: string,
    @Body() body: {
      direction: string;
      sender: string;
      contentType?: string;
      content: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    if (body.sender !== 'SALESPERSON' || body.direction !== 'OUTBOUND' || !body.content?.trim()) throw new BadRequestException('A nonempty salesperson reply is required');
    const conversation = await this.conversationService.findById(id);
    if (!conversation || conversation.isAgentActive) throw new BadRequestException('Take over the conversation before replying');
    const message = await this.conversationService.addMessage({
      conversationId: id,
      direction: body.direction as any,
      sender: body.sender as any,
      contentType: body.contentType as any,
      content: body.content,
      metadata: body.metadata,
    });
    if (conversation.channel === 'WHATSAPP') await this.whatsAppService.sendText(conversation.lead.contact.phone, body.content);
    return message;
  }

  @Patch(':id/handoff')
  async handOff(@Param('id') id: string) {
    return this.conversationService.handOff(id);
  }

  @Patch(':id/resume')
  async resume(@Param('id') id: string) {
    return this.conversationService.resume(id);
  }
}
