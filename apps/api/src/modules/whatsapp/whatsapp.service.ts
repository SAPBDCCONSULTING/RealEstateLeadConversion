import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface WhatsAppOutboundMessage {
  to: string;           // Phone number with country code
  type: 'text' | 'template' | 'interactive' | 'image' | 'document';
  text?: string;
  templateName?: string;
  templateParams?: string[];
  interactive?: Record<string, unknown>;
  mediaUrl?: string;
}

export interface WhatsAppInboundMessage {
  from: string;
  messageId: string;
  timestamp: string;
  type: string;
  text?: string;
  media?: { url: string; mimeType: string };
  location?: { latitude: number; longitude: number };
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  private readonly provider: string;

  constructor(private readonly configService: ConfigService) {
    this.provider = this.configService.get<string>('WHATSAPP_PROVIDER', 'gupshup');
    this.logger.log(`WhatsApp provider: ${this.provider}`);
  }

  /** Send a text message via WhatsApp */
  async sendText(to: string, text: string): Promise<{ messageId: string }> {
    this.logger.log(`[STUB] Sending text to ${to}: ${text.substring(0, 50)}...`);
    // TODO: Implement Gupshup / Meta Cloud API call
    return { messageId: `stub_${Date.now()}` };
  }

  /** Send a template message (for first-contact / re-engagement) */
  async sendTemplate(
    to: string,
    templateName: string,
    params: string[],
  ): Promise<{ messageId: string }> {
    this.logger.log(`[STUB] Sending template "${templateName}" to ${to}`);
    // TODO: Implement template sending
    return { messageId: `stub_${Date.now()}` };
  }

  /** Send an interactive message with buttons/lists */
  async sendInteractive(
    to: string,
    interactive: Record<string, unknown>,
  ): Promise<{ messageId: string }> {
    this.logger.log(`[STUB] Sending interactive to ${to}`);
    // TODO: Implement interactive message sending
    return { messageId: `stub_${Date.now()}` };
  }

  /** Parse an incoming webhook payload into a normalized message */
  parseInboundMessage(rawPayload: Record<string, unknown>): WhatsAppInboundMessage | null {
    this.logger.log('[STUB] Parsing inbound message');
    // TODO: Parse based on provider (Gupshup vs Meta)
    return null;
  }

  /** Verify webhook signature */
  verifyWebhookSignature(_payload: string, _signature: string): boolean {
    this.logger.log('[STUB] Verifying webhook signature');
    // TODO: Implement signature verification
    return true;
  }
}
