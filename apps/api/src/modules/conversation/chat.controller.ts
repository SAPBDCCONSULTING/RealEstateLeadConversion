import { Controller, Post, Get, Body, Param, Logger } from '@nestjs/common';
import { ChatService, SendChatMessageDto } from './chat.service';

@Controller('chat')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chatService: ChatService) {}

  /**
   * Send a message from website chat widget
   */
  @Post('message')
  async sendMessage(@Body() dto: SendChatMessageDto) {
    this.logger.log(`Website chat message received: "${dto.message}" (Session: ${dto.sessionId || 'new'})`);
    return this.chatService.processWidgetMessage(dto);
  }

  /**
   * Get history for a session
   */
  @Get('history/:sessionId')
  async getHistory(@Param('sessionId') sessionId: string) {
    return this.chatService.getSessionHistory(sessionId);
  }

  /**
   * Update visitor contact info
   */
  @Post('contact')
  async updateContact(
    @Body() body: { sessionId: string; name?: string; phone?: string; email?: string },
  ) {
    return this.chatService.updateVisitorContact(body.sessionId, body);
  }
}
