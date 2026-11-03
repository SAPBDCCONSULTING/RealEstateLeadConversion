import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { CrmSyncLeadData, GenericWebhookConfig } from './crm.types';

@Injectable()
export class GenericWebhookService {
  private readonly logger = new Logger(GenericWebhookService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Pushes lead event payload to a configured generic webhook URL
   */
  async pushEvent(
    event: string,
    leadData: CrmSyncLeadData,
    config?: GenericWebhookConfig,
  ): Promise<{ success: boolean; status?: number; simulated?: boolean; error?: string }> {
    const endpointUrl = config?.endpointUrl || this.configService.get<string>('CRM_GENERIC_WEBHOOK_URL');
    const secret = config?.secret || this.configService.get<string>('CRM_GENERIC_WEBHOOK_SECRET');

    const payload = {
      event,
      timestamp: new Date().toISOString(),
      leadId: leadData.leadId,
      tenantId: leadData.tenantId,
      data: {
        contact: leadData.contact,
        project: leadData.project,
        source: leadData.source,
        status: leadData.status,
        qualification: leadData.qualification,
        assignedSalesperson: leadData.assignedSalesperson,
        visit: leadData.visit,
        createdAt: leadData.createdAt,
      },
    };

    const payloadString = JSON.stringify(payload);

    if (endpointUrl && endpointUrl.startsWith('http')) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-LCA-Event': event,
        };

        if (secret) {
          const signature = crypto
            .createHmac('sha256', secret)
            .update(payloadString)
            .digest('hex');
          headers['X-LCA-Signature'] = `sha256=${signature}`;
        }

        const res = await fetch(endpointUrl, {
          method: 'POST',
          headers,
          body: payloadString,
        });

        this.logger.log(`Pushed CRM generic webhook (${event}) to ${endpointUrl} (HTTP ${res.status})`);
        return { success: res.ok, status: res.status };
      } catch (error: any) {
        this.logger.error(`Failed to push CRM generic webhook: ${error?.message || error}`);
        return { success: false, error: error?.message };
      }
    }

    // Dev Simulation Fallback
    this.logger.log(`[SIMULATOR GENERIC WEBHOOK] Event: "${event}" for Lead: ${leadData.contact.phone} (${leadData.leadId})`);
    return { success: true, simulated: true };
  }
}
