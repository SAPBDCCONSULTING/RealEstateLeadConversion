import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { FollowupService } from './followup.service';
import { FollowupProcessor } from './followup.processor';
import { DatabaseModule } from '../database/database.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { ConversationModule } from '../conversation/conversation.module';

@Module({
  imports: [
    DatabaseModule,
    WhatsAppModule,
    forwardRef(() => ConversationModule),
    BullModule.registerQueue({
      name: 'followup-queue',
    }),
  ],
  providers: [FollowupService, FollowupProcessor],
  exports: [FollowupService],
})
export class FollowupModule {}
