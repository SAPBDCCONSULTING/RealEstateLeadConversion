import { Controller, Post, Get, Body, Query, Logger, HttpCode, HttpStatus } from '@nestjs/common';
import { WebhookService } from './webhook.service';
import { PortalEmailPayload } from './portal-email-parser.service';

@Controller('webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly webhookService: WebhookService) {}

  /** Meta Ads webhook verification handshake (GET) */
  @Get('meta-ads')
  verifyMetaWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') token: string,
  ) {
    this.logger.log(`Meta Webhook verification requested: mode=${mode}`);
    return challenge || 'OK';
  }

  /** Meta Ads lead form webhook (POST) */
  @Post('meta-ads')
  @HttpCode(HttpStatus.OK)
  async metaAds(
    @Body() body: Record<string, unknown>,
    @Query('tenantId') tenantId?: string,
  ) {
    this.logger.log('Meta Ads webhook received');
    const event = await this.webhookService.storeEvent('meta_ads', body, tenantId);

    try {
      const result = await this.webhookService.processMetaAdsWebhook(body, tenantId);
      await this.webhookService.markProcessed(event.id);
      return { status: 'processed', eventId: event.id, ...result };
    } catch (error: any) {
      await this.webhookService.markFailed(event.id, error.message);
      return { status: 'error', eventId: event.id, error: error.message };
    }
  }

  /** Google Forms lead webhook (POST) */
  @Post('google-forms')
  @HttpCode(HttpStatus.OK)
  async googleForms(
    @Body() body: Record<string, unknown>,
    @Query('tenantId') tenantId?: string,
  ) {
    this.logger.log('Google Forms webhook received');
    const event = await this.webhookService.storeEvent('google_forms', body, tenantId);

    try {
      const result = await this.webhookService.processGoogleFormsWebhook(body, tenantId);
      await this.webhookService.markProcessed(event.id);
      return { status: 'processed', eventId: event.id, ...result };
    } catch (error: any) {
      await this.webhookService.markFailed(event.id, error.message);
      return { status: 'error', eventId: event.id, error: error.message };
    }
  }

  /** Real Estate Portal Email webhook (99acres, MagicBricks, Housing) (POST) */
  @Post('portal-email')
  @HttpCode(HttpStatus.OK)
  async portalEmail(
    @Body() body: PortalEmailPayload,
    @Query('tenantId') tenantId?: string,
  ) {
    this.logger.log(`Portal email webhook received. Subject: "${body?.subject}"`);
    const event = await this.webhookService.storeEvent(
      body.source || 'portal_email',
      body as unknown as Record<string, unknown>,
      tenantId || body.tenantId,
    );

    try {
      const result = await this.webhookService.processPortalEmailWebhook(body, tenantId || body.tenantId);
      await this.webhookService.markProcessed(event.id);
      return { status: 'processed', eventId: event.id, ...result };
    } catch (error: any) {
      await this.webhookService.markFailed(event.id, error.message);
      return { status: 'error', eventId: event.id, error: error.message };
    }
  }

  /** Generic webhook (for custom portals or CRM endpoints) */
  @Post('generic')
  @HttpCode(HttpStatus.OK)
  async generic(
    @Body() body: Record<string, unknown>,
    @Query('source') source: string = 'generic',
    @Query('tenantId') tenantId?: string,
  ) {
    this.logger.log(`Generic webhook from ${source}`);
    const event = await this.webhookService.storeEvent(source, body, tenantId);
    return { status: 'received', eventId: event.id };
  }

  /** List recent webhook events (admin) */
  @Get('events')
  async listEvents(@Query('limit') limit?: string) {
    return this.webhookService.getRecentEvents(Number(limit) > 0 ? Math.floor(Number(limit)) : 50);
  }
}
