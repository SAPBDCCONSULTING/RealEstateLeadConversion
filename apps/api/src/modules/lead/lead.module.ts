import { Module, forwardRef } from '@nestjs/common';
import { LeadService } from './lead.service';
import { LeadController } from './lead.controller';
import { LeadProcessor } from './lead.processor';
import { ConversationModule } from '../conversation/conversation.module';
import { VisitModule } from '../visit/visit.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [ConversationModule, VisitModule, forwardRef(() => WhatsAppModule)],
  controllers: [LeadController],
  providers: [LeadService, LeadProcessor],
  exports: [LeadService, LeadProcessor],
})
export class LeadModule {}
