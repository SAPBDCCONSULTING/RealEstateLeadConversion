import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { QualificationScore, Prisma } from '@prisma/client';

@Injectable()
export class QualificationService {
  private readonly logger = new Logger(QualificationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Get or initialize qualification profile for a lead */
  async getOrCreate(leadId: string) {
    let profile = await this.prisma.qualificationProfile.findUnique({
      where: { leadId },
    });

    if (!profile) {
      profile = await this.prisma.qualificationProfile.create({
        data: { leadId },
      });
    }

    return profile;
  }

  /** Update qualification profile with new data from conversation */
  async updateProfile(
    leadId: string,
    data: {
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
    // Calculate completeness
    const fields = [
      data.budget,
      data.configuration,
      data.preferredLocation,
      data.purchaseTimeline,
      data.purpose,
      data.financingStatus,
      data.decisionMakers,
    ];
    const filled = fields.filter(Boolean).length;
    const completeness = Math.round((filled / fields.length) * 100);

    return this.prisma.qualificationProfile.upsert({
      where: { leadId },
      create: {
        leadId,
        ...data as any,
        completeness,
      },
      update: {
        ...data as any,
        completeness,
      },
    });
  }

  /** Score a lead based on qualification data */
  async scoreProfile(leadId: string, score: QualificationScore, reason: string) {
    return this.prisma.qualificationProfile.update({
      where: { leadId },
      data: { score, scoreReason: reason },
    });
  }

  /** Get profile by lead ID */
  async findByLeadId(leadId: string) {
    return this.prisma.qualificationProfile.findUnique({
      where: { leadId },
      include: { lead: { include: { contact: true } } },
    });
  }
}
