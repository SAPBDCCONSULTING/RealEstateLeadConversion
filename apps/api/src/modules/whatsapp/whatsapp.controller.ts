import { Controller, Post, Get, Body, Query, Req, Logger } from '@nestjs/common';
import { Request } from 'express';
import { WhatsAppService } from './whatsapp.service';

@Controller('whatsapp')
export class WhatsAppController {
  private readonly logger = new Logger(WhatsAppController.name);

  constructor(private readonly whatsAppService: WhatsAppService) {}

  /**
   * WhatsApp webhook verification (GET) — Meta requires this
   */
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    // TODO: Validate verify_token from config
    this.logger.log('Webhook verification request received');
    if (mode === 'subscribe') {
      return challenge;
    }
    return 'OK';
  }

  /**
   * WhatsApp webhook handler (POST) — receives incoming messages
   */
  @Post('webhook')
  async handleWebhook(@Body() body: Record<string, unknown>, @Req() req: Request) {
    this.logger.log('Incoming WhatsApp webhook');

    // TODO: Verify signature
    // TODO: Parse message
    // TODO: Route to conversation engine

    const message = this.whatsAppService.parseInboundMessage(body);
    if (message) {
      this.logger.log(`Message from ${message.from}: ${message.text}`);
    }

    return { status: 'received' };
  }

  /**
   * Manual send endpoint (for testing/admin)
   */
  @Post('send')
  async sendMessage(
    @Body() body: { to: string; text: string },
  ) {
    return this.whatsAppService.sendText(body.to, body.text);
  }
}
