import { UaeModule } from './modules/uae/uae.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './modules/database/database.module';
import { QueueModule } from './modules/queue/queue.module';
import { AuthModule } from './modules/auth/auth.module';
import { LeadModule } from './modules/lead/lead.module';
import { ConversationModule } from './modules/conversation/conversation.module';
import { QualificationModule } from './modules/qualification/qualification.module';
import { VisitModule } from './modules/visit/visit.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { AIModule } from './modules/ai/ai.module';
import { BillingModule } from './modules/billing/billing.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { FollowupModule } from './modules/followup/followup.module';
import { CrmModule } from './modules/crm/crm.module';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { HealthController } from './modules/health/health.controller';

@Module({
  controllers: [HealthController],
  imports: [
    // Config — loads .env from project root
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        '../../.env',      // Monorepo root
        '.env',            // Local override
      ],
    }),

    // Infrastructure
    DatabaseModule,
    QueueModule,

    // Feature modules
    AuthModule,
    UaeModule,
    LeadModule,
    ConversationModule,
    QualificationModule,
    VisitModule,
    KnowledgeModule,
    WhatsAppModule,
    AIModule,
    BillingModule,
    WebhookModule,
    FollowupModule,
    CrmModule,
    AdminModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
