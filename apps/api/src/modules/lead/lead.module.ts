import { Module } from '@nestjs/common';
import { LeadService } from './lead.service';
import { LeadController } from './lead.controller';
import { LeadProcessor } from './lead.processor';
import { ConversationModule } from '../conversation/conversation.module';

@Module({
  imports: [ConversationModule],
  controllers: [LeadController],
  providers: [LeadService, LeadProcessor],
  exports: [LeadService],
})
export class LeadModule {}
