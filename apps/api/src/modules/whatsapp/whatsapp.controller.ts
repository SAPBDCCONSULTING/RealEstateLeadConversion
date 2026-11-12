import { Controller, Post, Get, Body, Query, Req, Res, Logger, HttpStatus, Inject, forwardRef } from '@nestjs/common';
import { Request, Response } from 'express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { WhatsAppService } from './whatsapp.service';
import { PrismaService } from '../database/prisma.service';
import { LeadProcessor } from '../lead/lead.processor';

@Controller('whatsapp')
export class WhatsAppController {
  private readonly logger = new Logger(WhatsAppController.name);

  constructor(
    private readonly whatsAppService: WhatsAppService,
    private readonly prisma: PrismaService,
    @InjectQueue('lead-processing') private readonly leadProcessingQueue: Queue,
    @Inject(forwardRef(() => LeadProcessor))
    private readonly leadProcessor: LeadProcessor,
  ) {}

  /**
   * Meta Webhook verification handshake (GET)
   * Meta calls this when setting up the webhook callback URL.
   */
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const configuredToken = this.whatsAppService.getVerifyToken();
    this.logger.log(`Meta Webhook handshake attempt. Mode: ${mode}`);

    if (mode === 'subscribe' && token === configuredToken) {
      this.logger.log('Webhook verification token matched successfully.');
      return res.status(HttpStatus.OK).send(challenge);
    }

    this.logger.warn(`Webhook verification token mismatch. Received: ${token}, Expected: ${configuredToken}`);
    return res.status(HttpStatus.FORBIDDEN).send('Forbidden');
  }

  /**
   * Official Webhook receiver (POST) — for Meta Cloud API & Gupshup
   */
  @Post('webhook')
  async handleWebhook(@Body() body: Record<string, unknown>, @Res() res: Response) {
    this.logger.log('Incoming WhatsApp webhook payload received');

    // Parse the message
    const inbound = this.whatsAppService.parseInboundMessage(body);

    if (inbound && inbound.text) {
      this.logger.log(`Received message from ${inbound.from} [${inbound.senderName}]: "${inbound.text}"`);

      // Store raw event for deduplication & auditing
      try {
        const webhookEvent = await this.prisma.webhookEvent.create({
          data: {
            source: 'whatsapp',
            rawPayload: body as any,
            status: 'RECEIVED',
          },
        });

        // Queue for asynchronous processing
        await this.leadProcessingQueue.add(
          'process-inbound-message',
          {
            inboundMessage: inbound,
            webhookEventId: webhookEvent.id,
          },
          {
            jobId: `wa_${inbound.messageId}`,
            removeOnComplete: 100,
            removeOnFail: 500,
          },
        );
      } catch (err: any) {
        this.logger.error(`Error saving or queueing WhatsApp event: ${err?.message || err}`);
      }
    } else {
      this.logger.log('Webhook event received was a status update or unhandled format.');
    }

    // Always acknowledge within 5 seconds as required by WhatsApp policies
    return res.status(HttpStatus.OK).json({ status: 'received' });
  }

  /**
   * Local Simulation Endpoint for development & testing
   * Allows testing without needing a live WhatsApp Business account.
   */
  @Post('simulate-incoming')
  async simulateIncoming(
    @Body()
    body: {
      from?: string;
      text: string;
      name?: string;
      tenantId?: string;
      projectId?: string;
    },
  ) {
    this.logger.log(`[SIMULATOR] Inbound simulated message from ${body.from || 'test lead'}: "${body.text}"`);

    // Resolve tenant and project if not provided (Multi-tenant support)
    let tenantId = body.tenantId;
    let projectId = body.projectId;

    if (!tenantId && body.text) {
      const lower = body.text.toLowerCase();
      if (lower.includes('delhi') || lower.includes('midtown') || lower.includes('moti nagar') || lower.includes('dlf')) {
        const delhi = await this.prisma.tenant.findUnique({ where: { slug: 'dlf-delhi' } });
        if (delhi) tenantId = delhi.id;
      } else if (lower.includes('gurgaon') || lower.includes('gurugram') || lower.includes('signature') || lower.includes('79b')) {
        const ggm = await this.prisma.tenant.findUnique({ where: { slug: 'signature-global' } });
        if (ggm) tenantId = ggm.id;
      }
    }

    if (!tenantId) {
      const defaultTenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: 'asc' } });
      tenantId = defaultTenant?.id;
    }

    if (!projectId && tenantId) {
      const defaultProject = await this.prisma.project.findFirst({ where: { tenantId } });
      projectId = defaultProject?.id;
    }

    const simulatedPayload: Record<string, unknown> = {
      source: 'simulator',
      simulated: true,
      from: body.from || '+919876543210',
      name: body.name || 'Test Buyer',
      text: body.text,
      tenantId,
      projectId,
    };

    const inbound = this.whatsAppService.parseInboundMessage(simulatedPayload)!;

    const webhookEvent = await this.prisma.webhookEvent.create({
      data: {
        tenantId,
        source: 'simulator',
        rawPayload: simulatedPayload as any,
        status: 'RECEIVED',
      },
    });

    // Execute simulated message directly in-process so developer testing works even when Redis is not running
    try {
      this.logger.log(`[SIMULATOR] Processing simulated message in-process for testing`);
      const result = await this.leadProcessor.processInboundMessage(inbound, webhookEvent.id);
      return {
        success: true,
        message: 'Simulated WhatsApp message processed by AI conversation engine',
        jobId: inbound.messageId,
        from: inbound.from,
        text: inbound.text,
        tenantId,
        projectId,
        ...result,
      };
    } catch (err: any) {
      this.logger.error(`Error processing simulated message: ${err?.message || err}`);
      return {
        success: false,
        error: err?.message,
      };
    }
  }

  /**
   * Direct send test endpoint
   */
  @Post('send')
  async sendMessage(@Body() body: { to: string; text: string }) {
    return this.whatsAppService.sendText(body.to, body.text);
  }
}
