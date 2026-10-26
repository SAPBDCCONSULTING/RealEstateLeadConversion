import { Controller, Get, Patch, Param, Body } from '@nestjs/common';
import { QualificationService } from './qualification.service';

@Controller('qualifications')
export class QualificationController {
  constructor(private readonly qualificationService: QualificationService) {}

  @Get('lead/:leadId')
  async findByLeadId(@Param('leadId') leadId: string) {
    return this.qualificationService.findByLeadId(leadId);
  }

  @Patch('lead/:leadId')
  async updateProfile(
    @Param('leadId') leadId: string,
    @Body() body: {
      budget?: string;
      configuration?: string;
      preferredLocation?: string;
      purchaseTimeline?: string;
      purpose?: string;
      financingStatus?: string;
      decisionMakers?: string;
      hasSeenOtherProjects?: boolean;
    },
  ) {
    return this.qualificationService.updateProfile(leadId, body);
  }

  @Patch('lead/:leadId/score')
  async scoreProfile(
    @Param('leadId') leadId: string,
    @Body() body: { score: string; reason: string },
  ) {
    return this.qualificationService.scoreProfile(
      leadId,
      body.score as any,
      body.reason,
    );
  }
}
