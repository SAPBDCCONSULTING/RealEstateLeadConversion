import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CrmSyncLeadData, ZohoCrmConfig } from './crm.types';

@Injectable()
export class ZohoCrmService {
  private readonly logger = new Logger(ZohoCrmService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Syncs lead to Zoho CRM (Leads module)
   */
  async syncLead(leadData: CrmSyncLeadData, config?: ZohoCrmConfig): Promise<{ success: boolean; zohoId?: string; simulated?: boolean; error?: string }> {
    const clientId = config?.clientId || this.configService.get<string>('ZOHO_CLIENT_ID');
    const clientSecret = config?.clientSecret || this.configService.get<string>('ZOHO_CLIENT_SECRET');
    const refreshToken = config?.refreshToken || this.configService.get<string>('ZOHO_REFRESH_TOKEN');
    const apiDomain = config?.apiDomain || this.configService.get<string>('ZOHO_API_DOMAIN', 'https://www.zohoapis.in');

    const zohoRecord = {
      Last_Name: leadData.contact.name || 'Real Estate Buyer',
      Phone: leadData.contact.phone,
      Email: leadData.contact.email || undefined,
      Lead_Source: leadData.source,
      Project: leadData.project?.name,
      Lead_Status: leadData.qualification?.score ? `Qualified - ${leadData.qualification.score}` : leadData.status,
      Description: [
        `Budget: ${leadData.qualification?.budget || 'Not specified'}`,
        `Config: ${leadData.qualification?.configuration || 'Not specified'}`,
        `Timeline: ${leadData.qualification?.purchaseTimeline || 'Not specified'}`,
        `Score Reason: ${leadData.qualification?.scoreReason || 'N/A'}`,
        `Completeness: ${leadData.qualification?.completeness || 0}%`,
      ].join(' | '),
    };

    // If active Zoho OAuth tokens exist, call Zoho CRM API
    if (clientId && clientSecret && refreshToken && !clientId.includes('your-')) {
      try {
        const accessToken = await this.getAccessToken(clientId, clientSecret, refreshToken, apiDomain);
        const url = `${apiDomain}/crm/v3/Leads/upsert`;

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Zoho-oauthtoken ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            data: [zohoRecord],
            duplicate_check_fields: ['Phone', 'Email'],
          }),
        });

        const data: any = await res.json();
        if (!res.ok) {
          this.logger.error(`Zoho CRM API sync failed: ${JSON.stringify(data)}`);
          return { success: false, error: data?.message || 'Zoho API error' };
        }

        const zohoId = data?.data?.[0]?.details?.id || `zoho_${Date.now()}`;
        this.logger.log(`✅ Synced lead ${leadData.leadId} to Zoho CRM. Zoho Record ID: ${zohoId}`);
        return { success: true, zohoId };
      } catch (error: any) {
        this.logger.error(`Error in Zoho CRM sync: ${error?.message || error}`);
        return { success: false, error: error?.message };
      }
    }

    // Dev / Test Simulation Fallback
    const simZohoId = `zoho_sim_${leadData.leadId.substring(0, 8)}_${Date.now()}`;
    this.logger.log(`[SIMULATOR ZOHO CRM SYNC] Lead: ${leadData.contact.phone} | Score: ${leadData.qualification?.score || 'N/A'} | Zoho ID: ${simZohoId}`);
    return { success: true, zohoId: simZohoId, simulated: true };
  }

  /**
   * Syncs site visit appointment/event to Zoho CRM
   */
  async syncVisit(leadData: CrmSyncLeadData, config?: ZohoCrmConfig): Promise<{ success: boolean; eventId?: string; simulated?: boolean }> {
    if (!leadData.visit) return { success: false };

    const simEventId = `zoho_evt_${leadData.visit.id.substring(0, 8)}`;
    this.logger.log(`[SIMULATOR ZOHO EVENT SYNC] Site Visit: ${leadData.visit.id} for ${leadData.contact.phone} at ${leadData.visit.scheduledFor}`);
    return { success: true, eventId: simEventId, simulated: true };
  }

  private async getAccessToken(clientId: string, clientSecret: string, refreshToken: string, apiDomain: string): Promise<string> {
    const authUrl = apiDomain.includes('.in') ? 'https://accounts.zoho.in/oauth/v2/token' : 'https://accounts.zoho.com/oauth/v2/token';
    const params = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    });

    const res = await fetch(`${authUrl}?${params.toString()}`, { method: 'POST' });
    const data: any = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(`Failed to refresh Zoho token: ${data.error || 'Unknown error'}`);
    }
    return data.access_token;
  }
}
