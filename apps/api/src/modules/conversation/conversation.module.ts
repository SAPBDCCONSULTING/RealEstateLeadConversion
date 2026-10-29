import { Module, forwardRef } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { ConversationController } from './conversation.controller';
import { ConversationEngineService } from './conversation-engine.service';
import { AIModule } from '../ai/ai.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { QualificationModule } from '../qualification/qualification.module';
import { VisitModule } from '../visit/visit.module';

@Module({
  imports: [
    AIModule,
    KnowledgeModule,
    QualificationModule,
    forwardRef(() => VisitModule),
  ],
  controllers: [ConversationController],
  providers: [ConversationService, ConversationEngineService],
  exports: [ConversationService, ConversationEngineService],
})
export class ConversationModule {}
