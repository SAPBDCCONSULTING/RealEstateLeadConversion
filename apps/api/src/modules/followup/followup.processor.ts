import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { FollowupService } from './followup.service';

@Processor('followup-queue')
export class FollowupProcessor extends WorkerHost {
  private readonly logger = new Logger(FollowupProcessor.name);

  constructor(private readonly followupService: FollowupService) {
    super();
  }

  async process(job: Job): Promise<any> {
    this.logger.log(`Processing follow-up job: ${job.name} (ID: ${job.id})`);

    switch (job.name) {
      case 'buyer-followup-nudge':
        return this.followupService.executeFollowUp(job.data);

      default:
        this.logger.warn(`Unknown job name on followup-queue: ${job.name}`);
        return null;
    }
  }
}
