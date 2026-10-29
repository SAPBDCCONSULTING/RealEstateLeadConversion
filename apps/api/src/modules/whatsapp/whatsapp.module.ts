import { Module } from '@nestjs/common';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppOutboundProcessor } from './whatsapp-outbound.processor';

@Module({
  controllers: [WhatsAppController],
  providers: [WhatsAppService, WhatsAppOutboundProcessor],
  exports: [WhatsAppService],
})
export class WhatsAppModule {}
