import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WhatsAppService } from './whatsapp.service';
import { PrismaService } from '../database/prisma.service';

export interface OutboundMessageJob {
  to: string;
  text: string;
  conversationId: string;
  messageId: string;
}

@Processor('whatsapp-outbound')
export class WhatsAppOutboundProcessor extends WorkerHost {
  private readonly logger = new Logger(WhatsAppOutboundProcessor.name);

  constructor(
    private readonly whatsAppService: WhatsAppService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<OutboundMessageJob>): Promise<any> {
    const { to, text, messageId } = job.data;
    this.logger.log(`Processing outbound WhatsApp message to ${to} (Message ID: ${messageId})`);

    const result = await this.whatsAppService.sendText(to, text);

    if (!result.success) {
      this.logger.error(`Failed to send outbound WhatsApp message: ${result.error}`);
      await this.prisma.message.update({
        where: { id: messageId },
        data: {
          metadata: {
            deliveryStatus: 'FAILED',
            error: result.error,
            attemptedAt: new Date().toISOString(),
          },
        },
      });
      throw new Error(`WhatsApp send failed: ${result.error}`);
    }

    // Update message status in DB
    await this.prisma.message.update({
      where: { id: messageId },
      data: {
        whatsappMessageId: result.messageId,
        metadata: {
          deliveryStatus: 'DELIVERED',
          providerMessageId: result.messageId,
          deliveredAt: new Date().toISOString(),
        },
      },
    });

    this.logger.log(`Outbound message successfully dispatched to ${to} (ID: ${result.messageId})`);
    return { status: 'sent', messageId: result.messageId };
  }
}
