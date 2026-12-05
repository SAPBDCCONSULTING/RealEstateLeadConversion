import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { LeadService } from '../lead/lead.service';
import { ConversationService } from '../conversation/conversation.service';
import { PortalEmailParserService, PortalEmailPayload } from './portal-email-parser.service';
import { CrmService } from '../crm/crm.service';
import {
  WebhookEventStatus,
  LeadSource,
  ConversationChannel,
  MessageDirection,
  MessageSender,
  ContentType,
  Prisma,
} from '@prisma/client';

export interface ExtractedMetaLead {
  name?: string;
  phone?: string;
  email?: string;
  campaign?: string;
  formId?: string;
  adId?: string;
  leadgenId?: string;
  projectName?: string;
  projectId?: string;
  tenantId?: string;
}

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly leadService: LeadService,
    private readonly conversationService: ConversationService,
    private readonly portalEmailParserService: PortalEmailParserService,
    @Inject(forwardRef(() => CrmService))
    private readonly crmService: CrmService,
    @InjectQueue('whatsapp-outbound') private readonly outboundQueue: Queue,
  ) {}

  /** Store a raw webhook event */
  async storeEvent(source: string, rawPayload: Record<string, unknown>, tenantId?: string) {
    return this.prisma.webhookEvent.create({
      data: {
        tenantId,
        source,
        rawPayload: rawPayload as Prisma.InputJsonValue,
        status: WebhookEventStatus.RECEIVED,
      },
    });
  }

  /** Mark event as processed */
  async markProcessed(eventId: string) {
    return this.prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: WebhookEventStatus.PROCESSED,
        processedAt: new Date(),
      },
    });
  }

  /** Mark event as failed */
  async markFailed(eventId: string, errorMessage: string) {
    return this.prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: WebhookEventStatus.FAILED,
        errorMessage,
      },
    });
  }

  /**
   * Task 2.1: Process Meta Lead Ads webhook (FR-1.2)
   * Ingest lead-form submission, create lead, trigger WhatsApp outreach within 60s
   */
  async processMetaAdsWebhook(payload: Record<string, unknown>, defaultTenantId?: string) {
    this.logger.log(`Processing Meta Ads webhook submission`);

    const extracted = this.extractMetaLeadData(payload);
    if (!extracted.phone) {
      throw new Error('Meta Ads webhook payload did not contain a valid phone number');
    }

    const { tenantId, project } = await this.resolveTenantAndProject(
      defaultTenantId || extracted.tenantId,
      extracted.projectId || extracted.projectName,
    );

    // 1. Create or deduplicate Lead
    const lead = await this.leadService.createLead({
      tenantId,
      phone: extracted.phone,
      name: extracted.name,
      email: extracted.email,
      source: LeadSource.META_ADS,
      projectId: project?.id,
      sourceDetail: {
        platform: 'meta',
        formId: extracted.formId,
        campaign: extracted.campaign,
        adId: extracted.adId,
        leadgenId: extracted.leadgenId,
        raw: payload,
      },
    });

    this.logger.log(`✅ Created Meta Lead Ads lead: ${lead.id} (${extracted.phone}, ${extracted.name || 'Anonymous'})`);

    // 2. Trigger WhatsApp outreach within 60s (FR-1.2)
    const outreachMessage = [
      `Hello ${extracted.name || 'there'}! 👋`,
      `Thank you for your interest in *${project?.name || 'our luxury residences'}* via our Facebook/Instagram ad.`,
      `I am your official AI property assistant. Would you like me to share the 2BHK/3BHK brochure, pricing breakdown, or help schedule a VIP site visit?`,
    ].join('\n');

    await this.triggerInitialOutreach(lead.id, extracted.phone, outreachMessage);

    // 3. Dispatch CRM sync
    await this.crmService.syncLeadLifecycle('lead.created', lead.id);

    return {
      success: true,
      leadId: lead.id,
      contactId: lead.contactId,
      phone: extracted.phone,
      outreachSent: true,
    };
  }

  /**
   * Task 2.2: Process Google Lead Forms webhook (FR-1.2)
   * Ingest Google Lead form submission, create lead, trigger WhatsApp outreach within 60s
   */
  async processGoogleFormsWebhook(payload: Record<string, unknown>, defaultTenantId?: string) {
    this.logger.log(`Processing Google Forms webhook submission`);

    const extracted = this.extractGoogleLeadData(payload);
    if (!extracted.phone) {
      throw new Error('Google Forms webhook payload did not contain a valid phone number');
    }

    const { tenantId, project } = await this.resolveTenantAndProject(
      defaultTenantId || extracted.tenantId,
      extracted.projectId || extracted.projectName,
    );

    // 1. Create or deduplicate Lead
    const lead = await this.leadService.createLead({
      tenantId,
      phone: extracted.phone,
      name: extracted.name,
      email: extracted.email,
      source: LeadSource.GOOGLE_ADS,
      projectId: project?.id,
      sourceDetail: {
        platform: 'google_ads',
        formId: extracted.formId,
        campaign: extracted.campaign,
        leadId: extracted.leadId,
        raw: payload,
      },
    });

    this.logger.log(`✅ Created Google Ads lead: ${lead.id} (${extracted.phone}, ${extracted.name || 'Anonymous'})`);

    // 2. Trigger WhatsApp outreach within 60s (FR-1.2)
    const outreachMessage = [
      `Hello ${extracted.name || 'there'}! 👋`,
      `Thank you for requesting information on *${project?.name || 'our property'}* through Google Search.`,
      `I'm your dedicated AI property advisor. How can I help you today? Would you like our latest price list, floor plans, or site visit timings?`,
    ].join('\n');

    await this.triggerInitialOutreach(lead.id, extracted.phone, outreachMessage);

    // 3. Dispatch CRM sync
    await this.crmService.syncLeadLifecycle('lead.created', lead.id);

    return {
      success: true,
      leadId: lead.id,
      contactId: lead.contactId,
      phone: extracted.phone,
      outreachSent: true,
    };
  }

  /**
   * Task 2.4: Process Portal Email Webhook (FR-1.4)
   * Receive forwarded email from 99acres/MagicBricks/Housing, parse into structured lead, trigger WhatsApp outreach
   */
  async processPortalEmailWebhook(payload: PortalEmailPayload, defaultTenantId?: string) {
    this.logger.log(`Processing real estate portal email webhook. Subject: "${payload.subject}"`);

    const parsed = this.portalEmailParserService.parse(payload);
    if (!parsed || !parsed.phone) {
      throw new Error('Unable to parse valid phone number from portal email');
    }

    const { tenantId, project } = await this.resolveTenantAndProject(
      defaultTenantId || payload.tenantId,
      payload.projectId || parsed.projectName,
    );

    // 1. Create Lead with Portal source
    const lead = await this.leadService.createLead({
      tenantId,
      phone: parsed.phone,
      name: parsed.name,
      email: parsed.email,
      source: LeadSource.PORTAL,
      projectId: project?.id,
      sourceDetail: {
        portal: parsed.portal,
        subject: payload.subject,
        budget: parsed.budget,
        configuration: parsed.configuration,
        comments: parsed.comments,
        rawDetails: parsed.rawDetails,
      },
    });

    this.logger.log(`✅ Created Portal lead from ${parsed.portal}: ${lead.id} (${parsed.phone}, ${parsed.name || 'Buyer'})`);

    // 2. Trigger WhatsApp outreach within 60s (FR-1.2, FR-1.4)
    const portalName = parsed.portal === '99acres' ? '99acres' : parsed.portal === 'magicbricks' ? 'MagicBricks' : parsed.portal === 'housing' ? 'Housing.com' : 'the property portal';
    const outreachMessage = [
      `Hello ${parsed.name || 'there'}! 👋`,
      `We received your inquiry regarding *${project?.name || 'our property'}* on ${portalName}.`,
      `I am your official AI property consultant. Would you like to check current unit availability, floor plans, or book a visit to our sample flat?`,
    ].join('\n');

    await this.triggerInitialOutreach(lead.id, parsed.phone, outreachMessage);

    // 3. Dispatch CRM sync
    await this.crmService.syncLeadLifecycle('lead.created', lead.id);

    return {
      success: true,
      leadId: lead.id,
      contactId: lead.contactId,
      phone: parsed.phone,
      portal: parsed.portal,
      outreachSent: true,
    };
  }

  /**
   * Helper to initiate conversation & enqueue WhatsApp outreach
   */
  private async triggerInitialOutreach(leadId: string, phone: string, text: string) {
    // 1. Find or create conversation
    const conversation = await this.conversationService.findOrCreate(leadId, ConversationChannel.WHATSAPP);

    // 2. Record outbound message in DB
    const message = await this.conversationService.addMessage({
      conversationId: conversation.id,
      direction: MessageDirection.OUTBOUND,
      sender: MessageSender.AI_AGENT,
      contentType: ContentType.TEXT,
      content: text,
      metadata: { outreachType: 'automated_lead_ad_greeting', status: 'QUEUED_FOR_DELIVERY' },
    });

    // 3. Enqueue to outbound queue
    await this.outboundQueue.add(
      'send-whatsapp-text',
      {
        to: phone,
        text,
        conversationId: conversation.id,
        messageId: message.id,
      },
      { removeOnComplete: 100, attempts: 3 },
    );
  }

  /**
   * Normalizes Meta Ads payload
   */
  private extractMetaLeadData(body: Record<string, unknown>): ExtractedMetaLead {
    let name = (body.name || body.full_name) as string | undefined;
    let phone = (body.phone || body.phone_number || body.mobile) as string | undefined;
    let email = body.email as string | undefined;
    let campaign = (body.campaign || body.campaign_name) as string | undefined;
    let formId = (body.form_id || body.formId) as string | undefined;
    let adId = (body.ad_id || body.adId) as string | undefined;
    let leadgenId = (body.leadgen_id || body.leadgenId) as string | undefined;
    let projectName = (body.project_name || body.project) as string | undefined;
    let projectId = body.projectId as string | undefined;
    let tenantId = body.tenantId as string | undefined;

    // Handle field_data array format from Meta Graph API
    if (Array.isArray(body.field_data)) {
      for (const field of body.field_data) {
        const fname = (field.name || '').toLowerCase();
        const fval = Array.isArray(field.values) ? field.values[0] : field.value;
        if (!fval) continue;

        if (fname.includes('name') && !fname.includes('project')) name = String(fval);
        else if (fname.includes('phone') || fname.includes('mobile')) phone = String(fval);
        else if (fname.includes('email')) email = String(fval);
        else if (fname.includes('project')) projectName = String(fval);
      }
    }

    // Handle nested Meta webhook entry structure
    if (Array.isArray(body.entry)) {
      const entry = body.entry[0] as any;
      const change = entry?.changes?.[0]?.value;
      if (change) {
        formId = formId || change.form_id;
        leadgenId = leadgenId || change.leadgen_id;
        adId = adId || change.ad_id;
        if (change.field_data) {
          return this.extractMetaLeadData({ ...body, field_data: change.field_data });
        }
      }
    }

    return {
      name,
      phone: this.normalizePhone(phone),
      email,
      campaign,
      formId,
      adId,
      leadgenId,
      projectName,
      projectId,
      tenantId,
    };
  }

  /**
   * Normalizes Google Lead Forms payload
   */
  private extractGoogleLeadData(body: Record<string, unknown>) {
    let name = (body.name || body.full_name) as string | undefined;
    let phone = (body.phone || body.phone_number) as string | undefined;
    let email = body.email as string | undefined;
    let campaign = (body.campaign || body.campaign_name || body.campaign_id) as string | undefined;
    let formId = (body.form_id || body.formId) as string | undefined;
    let leadId = (body.lead_id || body.leadId) as string | undefined;
    let projectName = (body.project_name || body.project) as string | undefined;
    let projectId = body.projectId as string | undefined;
    let tenantId = body.tenantId as string | undefined;

    // Handle Google's user_column_data array format
    if (Array.isArray(body.user_column_data)) {
      for (const col of body.user_column_data) {
        const cname = (col.column_name || col.column_id || '').toLowerCase();
        const cval = col.string_value || col.value;
        if (!cval) continue;

        if (cname.includes('name') && !cname.includes('project')) name = String(cval);
        else if (cname.includes('phone') || cname.includes('mobile')) phone = String(cval);
        else if (cname.includes('email')) email = String(cval);
        else if (cname.includes('project')) projectName = String(cval);
      }
    }

    return {
      name,
      phone: this.normalizePhone(phone),
      email,
      campaign,
      formId,
      leadId,
      projectName,
      projectId,
      tenantId,
    };
  }

  private normalizePhone(raw?: string): string | undefined {
    if (!raw) return undefined;
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      return `+91${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('0')) {
      return `+91${digits.substring(1)}`;
    }
    return raw.startsWith('+') ? raw : `+${digits}`;
  }

  private async resolveTenantAndProject(providedTenantId?: string, projectHint?: string) {
    let tenantId = providedTenantId;
    let project = null;

    // 1. If project hint given, check if it matches a project across any tenant
    if (projectHint) {
      project = await this.prisma.project.findFirst({
        where: {
          name: { contains: projectHint, mode: 'insensitive' },
        },
      });
      if (project) {
        tenantId = project.tenantId;
      } else {
        const lowerHint = projectHint.toLowerCase();
        if (lowerHint.includes('delhi') || lowerHint.includes('midtown') || lowerHint.includes('moti nagar') || lowerHint.includes('dlf')) {
          const delhiTenant = await this.prisma.tenant.findUnique({ where: { slug: 'dlf-delhi' } });
          if (delhiTenant) tenantId = delhiTenant.id;
        } else if (lowerHint.includes('gurgaon') || lowerHint.includes('gurugram') || lowerHint.includes('signature') || lowerHint.includes('79b')) {
          const ggmTenant = await this.prisma.tenant.findUnique({ where: { slug: 'signature-global' } });
          if (ggmTenant) tenantId = ggmTenant.id;
        }
      }
    }

    // 2. Fallback to provided or first tenant
    if (!tenantId) {
      const tenant = await this.prisma.tenant.findFirst({ orderBy: { createdAt: 'asc' } });
      if (!tenant) throw new Error('No tenant found in database');
      tenantId = tenant.id;
    }

    if (!project) {
      project = await this.prisma.project.findFirst({ where: { tenantId } });
    }

    return { tenantId, project };
  }

  /** Get recent webhook events */
  async getRecentEvents(limit = 50) {
    const take = Number(limit) > 0 ? Math.floor(Number(limit)) : 50;
    return this.prisma.webhookEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
