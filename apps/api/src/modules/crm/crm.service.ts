import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { ZohoCrmService } from './zoho-crm.service';
import { GenericWebhookService } from './generic-webhook.service';
import { GoogleSheetsService } from './google-sheets.service';
import { CrmEventType, CrmSyncLeadData, TenantCrmSettings } from './crm.types';

@Injectable()
export class CrmService {
  private readonly logger = new Logger(CrmService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsAppService: WhatsAppService,
    private readonly zohoService: ZohoCrmService,
    private readonly webhookService: GenericWebhookService,
    private readonly sheetsService: GoogleSheetsService,
  ) {}

  /**
   * Syncs lead across all active CRM channels on lifecycle events
   */
  async syncLeadLifecycle(event: CrmEventType, leadId: string) {
    this.logger.log(`Dispatching CRM sync [${event}] for Lead ID: ${leadId}`);

    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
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
    });

    if (!lead) {
      this.logger.warn(`Lead ${leadId} not found for CRM sync`);
      return { success: false, error: 'Lead not found' };
    }

    // Resolve tenant settings for CRM
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: lead.tenantId },
    });
    const settings = (tenant?.settings as any) || {};
    const crmSettings: TenantCrmSettings = settings.crm || {};

    const latestVisit = lead.visitRequests?.[0];

    const leadData: CrmSyncLeadData = {
      leadId: lead.id,
      tenantId: lead.tenantId,
      contact: {
        name: lead.contact.name,
        phone: lead.contact.phone,
        email: lead.contact.email,
      },
      project: lead.project
        ? {
            id: lead.project.id,
            name: lead.project.name,
            reraId: lead.project.reraId,
          }
        : null,
      source: lead.source,
      status: lead.status,
      qualification: lead.qualificationProfile
        ? {
            score: lead.qualificationProfile.score,
            scoreReason: lead.qualificationProfile.scoreReason,
            budget: lead.qualificationProfile.budget,
            budgetMin: lead.qualificationProfile.budgetMin, budgetMax: lead.qualificationProfile.budgetMax, currency: lead.qualificationProfile.currency, propertyPreference: lead.qualificationProfile.propertyPreference,
            configuration: lead.qualificationProfile.configuration,
            purchaseTimeline: lead.qualificationProfile.purchaseTimeline,
            purpose: lead.qualificationProfile.purpose,
            financingStatus: lead.qualificationProfile.financingStatus,
            completeness: lead.qualificationProfile.completeness,
          }
        : null,
      assignedSalesperson: lead.assignedTo
        ? {
            name: lead.assignedTo.name,
            phone: lead.assignedTo.phone,
            email: lead.assignedTo.email,
          }
        : null,
      visit: latestVisit
        ? {
            id: latestVisit.id,
            scheduledFor: latestVisit.requestedSlot || latestVisit.createdAt,
            status: latestVisit.status,
            salespersonName: lead.assignedTo?.name,
          }
        : null,
      createdAt: lead.createdAt,
    };

    // 1. Sync to Zoho CRM
    const zohoResult = await this.zohoService.syncLead(leadData, crmSettings.zoho);

    // 2. Sync to Generic Webhook
    const webhookResult = await this.webhookService.pushEvent(event, leadData, crmSettings.genericWebhook);

    // 3. Sync to Google Sheets
    const sheetsResult = await this.sheetsService.appendLeadRow(leadData, crmSettings.googleSheets);

    // 4. Record Audit Log
    await this.prisma.auditLog.create({
      data: {
        tenantId: lead.tenantId,
        action: `CRM_SYNC_${event.toUpperCase().replace('.', '_')}`,
        entityType: 'Lead',
        entityId: lead.id,
        details: {
          event,
          zoho: zohoResult,
          genericWebhook: webhookResult,
          googleSheets: sheetsResult,
        },
      },
    }).catch((e) => this.logger.warn(`Could not record CRM audit log: ${e?.message}`));

    return {
      success: true,
      event,
      leadId,
      zoho: zohoResult,
      genericWebhook: webhookResult,
      googleSheets: sheetsResult,
    };
  }

  /**
   * Task 2.7: Hot Lead Instant Alert — WhatsApp push to salesperson for hot-scored leads (FR-6.3)
   */
  async triggerHotLeadAlert(leadId: string, profile?: any) {
    this.logger.log(`Triggering Hot Lead instant alert for lead: ${leadId}`);

    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        contact: true,
        project: true,
        assignedTo: true,
        qualificationProfile: true,
      },
    });

    if (!lead) return;

    // Resolve target salesperson to alert
    let recipientPhone = lead.assignedTo?.phone;
    let recipientName = lead.assignedTo?.name || 'Sales Representative';

    if (!recipientPhone) {
      // Find a sales executive or customer admin in the tenant
      const defaultUser = await this.prisma.user.findFirst({
        where: {
          tenantId: lead.tenantId,
          role: { in: ['SALES_EXECUTIVE', 'SALES_MANAGER', 'CUSTOMER_ADMIN'] },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (defaultUser?.phone) {
        recipientPhone = defaultUser.phone;
        recipientName = defaultUser.name;
      }
    }

    if (!recipientPhone) {
      this.logger.warn(`No phone number found to send Hot Lead alert for lead ${leadId}`);
      return;
    }

    const qual = profile || lead.qualificationProfile;
    const alertMessage = [
      `🔥 *HOT LEAD INSTANT ALERT* 🔥`,
      `A high-intent buyer just reached HOT qualification!`,
      ``,
      `👤 *Buyer:* ${lead.contact.name || 'Valued Buyer'} (${lead.contact.phone})`,
      `🏢 *Project:* ${lead.project?.name || 'General Inquiry'}`,
      `💰 *Budget:* ${qual?.budget || 'Not specified'}`,
      `📐 *Config:* ${qual?.configuration || 'Not specified'}`,
      `⏱️ *Timeline:* ${qual?.purchaseTimeline || 'Immediate'}`,
      `💡 *Financing:* ${qual?.financingStatus || 'N/A'}`,
      `🎯 *Reason:* ${qual?.scoreReason || 'High match with property requirements'}`,
      ``,
      `👉 *Action:* Reply *TAKEOVER ${lead.contact.phone}* to pause the AI and call or chat directly with this buyer!`,
    ].join('\n');

    await this.whatsAppService.sendText(recipientPhone, alertMessage);
    this.logger.log(`🚨 Dispatched Hot Lead instant WhatsApp alert to ${recipientName} (${recipientPhone})`);

    // Record in Audit Log
    await this.prisma.auditLog.create({
      data: {
        tenantId: lead.tenantId,
        action: 'HOT_LEAD_ALERT_SENT',
        entityType: 'Lead',
        entityId: lead.id,
        details: {
          recipientPhone,
          recipientName,
          score: 'HOT',
          budget: qual?.budget,
          configuration: qual?.configuration,
        },
      },
    }).catch((e) => this.logger.warn(`Could not record Hot Lead audit log: ${e?.message}`));
  }
}
