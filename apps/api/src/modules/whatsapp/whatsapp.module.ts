import { Module, forwardRef } from '@nestjs/common';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppOutboundProcessor } from './whatsapp-outbound.processor';
import { LeadModule } from '../lead/lead.module';

@Module({
  imports: [forwardRef(() => LeadModule)],
  controllers: [WhatsAppController],
  providers: [WhatsAppService, WhatsAppOutboundProcessor],
  exports: [WhatsAppService],
})
export class WhatsAppModule {}
