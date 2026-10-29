import { Module } from '@nestjs/common';
import { VisitService } from './visit.service';
import { VisitController } from './visit.controller';
import { VisitProcessor } from './visit.processor';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [WhatsAppModule],
  controllers: [VisitController],
  providers: [VisitService, VisitProcessor],
  exports: [VisitService],
})
export class VisitModule {}
