import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { VisitService } from './visit.service';

@Processor('visit-reminders')
export class VisitProcessor extends WorkerHost {
  private readonly logger = new Logger(VisitProcessor.name);

  constructor(private readonly visitService: VisitService) {
    super();
  }

  async process(job: Job<any>): Promise<any> {
    this.logger.log(`Executing visit background job: ${job.name} (ID: ${job.id})`);

    switch (job.name) {
      case 'check-visit-confirmation-timeout':
        await this.visitService.handleConfirmationTimeout(job.data.visitRequestId);
        return { status: 'timeout_checked' };

      case 'visit-reminder-24h':
        await this.visitService.sendVisitReminder(job.data.visitId, '24h');
        return { status: 'reminder_24h_sent' };

      case 'visit-reminder-2h':
        await this.visitService.sendVisitReminder(job.data.visitId, '2h');
        return { status: 'reminder_2h_sent' };

      case 'visit-post-check':
        await this.visitService.sendPostVisitCheck(job.data.visitId);
        return { status: 'post_check_executed' };

      default:
        this.logger.warn(`Unknown visit job name: ${job.name}`);
        return { status: 'unhandled' };
    }
  }
}
