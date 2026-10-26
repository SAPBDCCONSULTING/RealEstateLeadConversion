import { Controller, Post, Get, Body, Query, Logger } from '@nestjs/common';
import { WebhookService } from './webhook.service';

@Controller('webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly webhookService: WebhookService) {}

  /** Meta Ads lead form webhook */
  @Post('meta-ads')
  async metaAds(@Body() body: Record<string, unknown>) {
    this.logger.log('Meta Ads webhook received');
    const event = await this.webhookService.storeEvent('meta_ads', body);

    try {
      await this.webhookService.processMetaAdsWebhook(body);
      await this.webhookService.markProcessed(event.id);
    } catch (error: any) {
      await this.webhookService.markFailed(event.id, error.message);
    }

    return { status: 'received', eventId: event.id };
  }

  /** Google Forms webhook */
  @Post('google-forms')
  async googleForms(@Body() body: Record<string, unknown>) {
    this.logger.log('Google Forms webhook received');
    const event = await this.webhookService.storeEvent('google_forms', body);

    try {
      await this.webhookService.processGoogleFormsWebhook(body);
      await this.webhookService.markProcessed(event.id);
    } catch (error: any) {
      await this.webhookService.markFailed(event.id, error.message);
    }

    return { status: 'received', eventId: event.id };
  }

  /** Generic webhook (for portals like 99acres, MagicBricks) */
  @Post('generic')
  async generic(
    @Body() body: Record<string, unknown>,
    @Query('source') source: string,
    @Query('tenantId') tenantId?: string,
  ) {
    this.logger.log(`Generic webhook from ${source}`);
    const event = await this.webhookService.storeEvent(source, body, tenantId);
    return { status: 'received', eventId: event.id };
  }

  /** List recent webhook events (admin) */
  @Get('events')
  async listEvents(@Query('limit') limit?: number) {
    return this.webhookService.getRecentEvents(limit);
  }
}
