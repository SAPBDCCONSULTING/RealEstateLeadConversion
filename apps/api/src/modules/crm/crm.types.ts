export type CrmEventType =
  | 'lead.created'
  | 'lead.qualified'
  | 'visit.scheduled'
  | 'visit.completed'
  | 'visit.noshow';

export interface ZohoCrmConfig {
  enabled?: boolean;
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  apiDomain?: string; // 'https://www.zohoapis.in' or 'https://www.zohoapis.com'
}

export interface GenericWebhookConfig {
  enabled?: boolean;
  endpointUrl?: string;
  secret?: string;
}

export interface GoogleSheetsConfig {
  enabled?: boolean;
  webhookUrl?: string; // Google Apps Script Webhook or Zapier/Make webhook
  spreadsheetId?: string;
  sheetName?: string;
}

export interface TenantCrmSettings {
  zoho?: ZohoCrmConfig;
  genericWebhook?: GenericWebhookConfig;
  googleSheets?: GoogleSheetsConfig;
}

export interface CrmSyncLeadData {
  leadId: string;
  tenantId: string;
  contact: {
    name?: string | null;
    phone: string;
    email?: string | null;
  };
  project?: {
    id: string;
    name: string;
    reraId?: string | null;
  } | null;
  source: string;
  status: string;
  qualification?: {
    score?: string | null;
    scoreReason?: string | null;
    budget?: string | null;
    budgetMin?: number | null;
    budgetMax?: number | null;
    currency?: string;
    propertyPreference?: string | null;
    configuration?: string | null;
    purchaseTimeline?: string | null;
    purpose?: string | null;
    financingStatus?: string | null;
    completeness?: number | null;
  } | null;
  assignedSalesperson?: {
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  } | null;
  visit?: {
    id: string;
    scheduledFor: Date;
    status: string;
    salespersonName?: string | null;
  } | null;
  createdAt: Date;
}
