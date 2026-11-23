import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface WhatsAppInboundMessage {
  from: string;           // Phone number in E.164 format (e.g. "+971500000000")
  senderName?: string;
  messageId: string;
  timestamp: string;
  type: 'text' | 'image' | 'document' | 'interactive' | 'location' | 'unknown';
  text?: string;
  media?: { url: string; mimeType: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  rawPayload: Record<string, unknown>;
  tenantId?: string;
  projectId?: string;
}

export interface WhatsAppOutboundResult {
  success: boolean;
  messageId: string;
  error?: string;
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  private readonly provider: string;
  private readonly metaPhoneNumberId?: string;
  private readonly metaAccessToken?: string;
  private readonly metaVerifyToken?: string;
  private readonly gupshupApiKey?: string;
  private readonly gupshupAppName?: string;

  constructor(private readonly configService: ConfigService) {
    this.provider = this.configService.get<string>('WHATSAPP_PROVIDER', 'meta');
    this.metaPhoneNumberId = this.configService.get<string>('META_PHONE_NUMBER_ID');
    this.metaAccessToken = this.configService.get<string>('META_ACCESS_TOKEN');
    this.metaVerifyToken = this.configService.get<string>('META_VERIFY_TOKEN', 'lead_agent_verify_token_123');
    this.gupshupApiKey = this.configService.get<string>('GUPSHUP_API_KEY');
    this.gupshupAppName = this.configService.get<string>('GUPSHUP_APP_NAME');

    this.logger.log(`WhatsApp provider configured: ${this.provider}`);
  }

  getVerifyToken(): string {
    return this.metaVerifyToken || 'lead_agent_verify_token_123';
  }

  /**
   * Normalizes incoming webhook payload from Meta, Gupshup, or Simulation
   */
  parseInboundMessage(body: Record<string, unknown>): WhatsAppInboundMessage | null {
    // 1. Simulation Payload
    if (body.source === 'simulator' || body.simulated) {
      return {
        from: String(body.from || '+971500000000'),
        senderName: body.name ? String(body.name) : 'Lead Buyer',
        messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        timestamp: new Date().toISOString(),
        type: 'text',
        text: String(body.text || ''),
        rawPayload: body,
        tenantId: body.tenantId ? String(body.tenantId) : undefined,
        projectId: body.projectId ? String(body.projectId) : undefined,
      };
    }

    // 2. Meta Cloud API Payload
    if (body.object === 'whatsapp_business_account' && Array.isArray(body.entry)) {
      try {
        const entry = body.entry[0] as any;
        const change = entry?.changes?.[0]?.value;
        const contact = change?.contacts?.[0];
        const message = change?.messages?.[0];

        if (!message) {
          // Status updates (sent/delivered/read)
          return null;
        }

        const senderPhone = `+${message.from.replace(/\D/g, '')}`;
        const senderName = contact?.profile?.name || 'WhatsApp Buyer';

        let text = '';
        let type: WhatsAppInboundMessage['type'] = 'text';

        if (message.type === 'text') {
          text = message.text?.body || '';
          type = 'text';
        } else if (message.type === 'interactive') {
          type = 'interactive';
          text = message.interactive?.button_reply?.title || message.interactive?.list_reply?.title || '';
        } else if (message.type === 'image' || message.type === 'document') {
          type = message.type;
        } else if (message.type === 'location') {
          type = 'location';
        }

        return {
          from: senderPhone,
          senderName,
          messageId: message.id,
          timestamp: message.timestamp ? new Date(parseInt(message.timestamp, 10) * 1000).toISOString() : new Date().toISOString(),
          type,
          text,
          rawPayload: body,
        };
      } catch (err) {
        this.logger.error('Failed to parse Meta WhatsApp payload', err);
        return null;
      }
    }

    // 3. Gupshup Payload
    if (body.type === 'message' || body.payload) {
      try {
        const payload = (body.payload || body) as any;
        const senderPhone = `+${String(payload.sender?.phone || payload.source || '').replace(/\D/g, '')}`;
        const senderName = payload.sender?.name || 'Gupshup Buyer';

        return {
          from: senderPhone,
          senderName,
          messageId: payload.id || `gup_${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'text',
          text: payload.payload?.text || payload.text || '',
          rawPayload: body,
        };
      } catch (err) {
        this.logger.error('Failed to parse Gupshup payload', err);
        return null;
      }
    }

    return null;
  }

  /**
   * Send text message to buyer via configured provider
   */
  async sendText(to: string, text: string): Promise<WhatsAppOutboundResult> {
    const cleanTo = to.replace(/\D/g, '');

    // 1. Meta Cloud API
    if (this.provider === 'meta' && this.metaPhoneNumberId && this.metaAccessToken && !this.metaAccessToken.includes('your-meta-access-token')) {
      try {
        const url = `https://graph.facebook.com/v20.0/${this.metaPhoneNumberId}/messages`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.metaAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanTo,
            type: 'text',
            text: { preview_url: false, body: text },
          }),
        });

        const data: any = await res.json();
        if (!res.ok) {
          this.logger.error(`Meta Cloud API send failed: ${JSON.stringify(data)}`);
          return { success: false, messageId: '', error: data?.error?.message || 'Meta API error' };
        }

        const msgId = data?.messages?.[0]?.id || `meta_${Date.now()}`;
        this.logger.log(`WhatsApp message sent via Meta to ${to} (ID: ${msgId})`);
        return { success: true, messageId: msgId };
      } catch (error: any) {
        this.logger.error(`Error sending message via Meta: ${error?.message || error}`);
        return { success: false, messageId: '', error: error?.message };
      }
    }

    // 2. Gupshup API
    if (this.provider === 'gupshup' && this.gupshupApiKey && !this.gupshupApiKey.includes('your-gupshup-api-key')) {
      try {
        const url = 'https://api.gupshup.io/wa/api/v1/msg';
        const params = new URLSearchParams();
        params.append('channel', 'whatsapp');
        params.append('source', this.gupshupAppName || '');
        params.append('destination', cleanTo);
        params.append('message', JSON.stringify({ type: 'text', text }));

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'apikey': this.gupshupApiKey,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        const data: any = await res.json();
        const msgId = data?.messageId || `gup_${Date.now()}`;
        this.logger.log(`WhatsApp message sent via Gupshup to ${to} (ID: ${msgId})`);
        return { success: true, messageId: msgId };
      } catch (error: any) {
        this.logger.error(`Error sending message via Gupshup: ${error?.message || error}`);
        return { success: false, messageId: '', error: error?.message };
      }
    }

    // 3. Simulator / Dev Fallback mode
    const simId = `sim_out_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    this.logger.log(`[SIMULATOR OUTBOUND] To: ${to} | Text: "${text}" | ID: ${simId}`);
    return { success: true, messageId: simId };
  }

  /**
   * Meta HMAC signature validation
   */
  verifyMetaSignature(rawBody: string, signatureHeader?: string, appSecret?: string): boolean {
    if (!signatureHeader || !appSecret) return true; // dev bypass
    try {
      const hmac = crypto.createHmac('sha256', appSecret);
      const digest = `sha256=${hmac.update(rawBody).digest('hex')}`;
      return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(digest));
    } catch {
      return false;
    }
  }
}
