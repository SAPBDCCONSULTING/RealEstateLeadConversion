import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CrmSyncLeadData, GoogleSheetsConfig } from './crm.types';

@Injectable()
export class GoogleSheetsService {
  private readonly logger = new Logger(GoogleSheetsService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Appends or updates a lead row in Google Sheets
   */
  async appendLeadRow(
    leadData: CrmSyncLeadData,
    config?: GoogleSheetsConfig,
  ): Promise<{ success: boolean; row?: any[]; simulated?: boolean; error?: string }> {
    const webhookUrl = config?.webhookUrl || this.configService.get<string>('GOOGLE_SHEETS_WEBHOOK_URL');

    const formattedRow = [
      new Date().toISOString(),
      leadData.leadId,
      leadData.contact.name || 'N/A',
      leadData.contact.phone,
      leadData.contact.email || 'N/A',
      leadData.source,
      leadData.project?.name || 'N/A',
      leadData.status,
      leadData.qualification?.score || 'UNQUALIFIED',
      leadData.qualification?.budget || 'N/A',
      leadData.qualification?.configuration || 'N/A',
      leadData.qualification?.purchaseTimeline || 'N/A',
      leadData.qualification?.purpose || 'N/A',
      leadData.qualification?.financingStatus || 'N/A',
      leadData.assignedSalesperson?.name || 'Unassigned',
      leadData.visit ? `${leadData.visit.status} (${new Date(leadData.visit.scheduledFor).toLocaleDateString()})` : 'No Visit',
      leadData.qualification?.scoreReason || '',
    ];

    if (webhookUrl && webhookUrl.startsWith('http')) {
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'append_row',
            sheetName: config?.sheetName || 'Leads',
            row: formattedRow,
          }),
        });

        this.logger.log(`Appended lead row to Google Sheets via Webhook (HTTP ${res.status})`);
        return { success: res.ok, row: formattedRow };
      } catch (error: any) {
        this.logger.error(`Failed to append row to Google Sheets: ${error?.message || error}`);
        return { success: false, error: error?.message, row: formattedRow };
      }
    }

    // Dev Simulation Fallback
    this.logger.log(
      `[SIMULATOR GOOGLE SHEETS] Appended Row for ${leadData.contact.phone} | Score: ${leadData.qualification?.score || 'N/A'} | Budget: ${leadData.qualification?.budget || 'N/A'}`,
    );
    return { success: true, row: formattedRow, simulated: true };
  }
}
