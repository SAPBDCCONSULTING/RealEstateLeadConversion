// ─── Enums ────────────────────────────────────────────────
// These mirror the Prisma enums for use in shared code

export enum UserRole {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  CUSTOMER_ADMIN = 'CUSTOMER_ADMIN',
  SALES_MANAGER = 'SALES_MANAGER',
  SALES_EXECUTIVE = 'SALES_EXECUTIVE',
}

export enum LeadSource {
  WHATSAPP = 'WHATSAPP',
  META_ADS = 'META_ADS',
  GOOGLE_ADS = 'GOOGLE_ADS',
  WEBSITE = 'WEBSITE',
  PORTAL = 'PORTAL',
  MISSED_CALL = 'MISSED_CALL',
}

export enum LeadStatus {
  NEW = 'NEW',
  QUALIFYING = 'QUALIFYING',
  QUALIFIED = 'QUALIFIED',
  VISIT_REQUESTED = 'VISIT_REQUESTED',
  VISIT_BOOKED = 'VISIT_BOOKED',
  VISIT_COMPLETED = 'VISIT_COMPLETED',
  CONVERTED = 'CONVERTED',
  LOST = 'LOST',
}

export enum QualificationScore {
  HOT = 'HOT',
  WARM = 'WARM',
  COLD = 'COLD',
}

export enum PurchasePurpose {
  SELF_USE = 'SELF_USE',
  INVESTMENT = 'INVESTMENT',
}

export enum FinancingStatus {
  LOAN_NEEDED = 'LOAN_NEEDED',
  PRE_APPROVED = 'PRE_APPROVED',
  CASH = 'CASH',
}

export enum ConversationChannel {
  WHATSAPP = 'WHATSAPP',
  WEBSITE_CHAT = 'WEBSITE_CHAT',
}

export enum ConversationState {
  GREETING = 'GREETING',
  DISCOVERY = 'DISCOVERY',
  QUALIFYING = 'QUALIFYING',
  PROPERTY_DISCUSSION = 'PROPERTY_DISCUSSION',
  VISIT_PROPOSAL = 'VISIT_PROPOSAL',
  ACTIVE = 'ACTIVE',
  HANDED_OFF = 'HANDED_OFF',
  CLOSED = 'CLOSED',
}

export enum MessageDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND',
}

export enum MessageSender {
  BUYER = 'BUYER',
  AI_AGENT = 'AI_AGENT',
  SALESPERSON = 'SALESPERSON',
}

export enum ContentType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  DOCUMENT = 'DOCUMENT',
  LOCATION = 'LOCATION',
  VOICE_NOTE = 'VOICE_NOTE',
  TEMPLATE = 'TEMPLATE',
  INTERACTIVE = 'INTERACTIVE',
}

export enum VisitRequestStatus {
  PENDING_CONFIRMATION = 'PENDING_CONFIRMATION',
  CONFIRMED = 'CONFIRMED',
  DECLINED = 'DECLINED',
  RESCHEDULED = 'RESCHEDULED',
  CANCELLED = 'CANCELLED',
}

export enum VisitStatus {
  UPCOMING = 'UPCOMING',
  REMINDER_SENT = 'REMINDER_SENT',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
  CANCELLED = 'CANCELLED',
}

export enum BillingEventType {
  VISIT_FEE = 'VISIT_FEE',
  SUBSCRIPTION = 'SUBSCRIPTION',
}

export enum BillingEventStatus {
  PENDING = 'PENDING',
  INVOICED = 'INVOICED',
  PAID = 'PAID',
  DISPUTED = 'DISPUTED',
}

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  SENT = 'SENT',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
}

export enum ProjectStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum WebhookEventStatus {
  RECEIVED = 'RECEIVED',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
  DUPLICATE = 'DUPLICATE',
}

// ─── Constants ────────────────────────────────────────────

export const API_VERSION = 'v1';
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const BILLING = {
  DEFAULT_VISIT_FEE_AED: 500,
  TAX_RATE: 0,
  CURRENCY: 'AED',
} as const;

// ─── Type Helpers ─────────────────────────────────────────

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export interface ProjectConfiguration {
  type: string;       // e.g., "2BHK", "3BHK"
  area: string;       // e.g., "1200 sq ft"
  priceRange: string; // e.g., "AED 80L - AED 1.2Cr"
}

export interface SourceDetail {
  campaign?: string;
  adSet?: string;
  adName?: string;
  formId?: string;
  formName?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  [key: string]: unknown;
}

export type PropertyPreference = 'OFF_PLAN' | 'READY' | 'EITHER';
export type BuyerLanguage = 'en' | 'ar' | 'hi';
export interface AedBudget { budget: string; budgetMin: number; budgetMax: number; currency: 'AED'; }
