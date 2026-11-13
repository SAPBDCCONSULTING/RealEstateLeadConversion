import { GuardrailsService } from '../guardrails/guardrails.service';
import { Module, forwardRef } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { ConversationController } from './conversation.controller';
import { ConversationEngineService } from './conversation-engine.service';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { AIModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { QualificationModule } from '../qualification/qualification.module';
import { VisitModule } from '../visit/visit.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { FollowupModule } from '../followup/followup.module';

@Module({
  imports: [
    AIModule,
    KnowledgeModule,
    QualificationModule,
    WhatsAppModule,
    forwardRef(() => VisitModule),
    forwardRef(() => FollowupModule),
  ],
  controllers: [ConversationController, ChatController],
  providers: [GuardrailsService, ConversationService, ConversationEngineService, ChatService],
  exports: [ConversationService, ConversationEngineService, ChatService],
})
export class ConversationModule {}
