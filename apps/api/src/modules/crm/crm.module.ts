import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { ZohoCrmService } from './zoho-crm.service';
import { GenericWebhookService } from './generic-webhook.service';
import { GoogleSheetsService } from './google-sheets.service';
import { CrmService } from './crm.service';
import { CrmController } from './crm.controller';

@Module({
  imports: [DatabaseModule, WhatsAppModule],
  controllers: [CrmController],
  providers: [
    ZohoCrmService,
    GenericWebhookService,
    GoogleSheetsService,
    CrmService,
  ],
  exports: [CrmService, ZohoCrmService, GenericWebhookService, GoogleSheetsService],
})
export class CrmModule {}
