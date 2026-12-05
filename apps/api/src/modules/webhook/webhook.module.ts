import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WebhookService } from './webhook.service';
import { WebhookController } from './webhook.controller';
import { PortalEmailParserService } from './portal-email-parser.service';
import { DatabaseModule } from '../database/database.module';
import { LeadModule } from '../lead/lead.module';
import { ConversationModule } from '../conversation/conversation.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { CrmModule } from '../crm/crm.module';

@Module({
  imports: [
    DatabaseModule,
    LeadModule,
    ConversationModule,
    WhatsAppModule,
    forwardRef(() => CrmModule),
    BullModule.registerQueue({
      name: 'whatsapp-outbound',
    }),
  ],
  controllers: [WebhookController],
  providers: [WebhookService, PortalEmailParserService],
  exports: [WebhookService, PortalEmailParserService],
})
export class WebhookModule {}
