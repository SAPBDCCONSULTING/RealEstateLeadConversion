import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AIService, ExtractedBuyerProfile } from '../ai/ai.service';
import { CrmService } from '../crm/crm.service';
import { QualificationScore, LeadStatus, PurchasePurpose, FinancingStatus, Prisma } from '@prisma/client';

@Injectable()
export class QualificationService {
  private readonly logger = new Logger(QualificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AIService,
    private readonly crmService: CrmService,
  ) {}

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

  /**
   * Run extraction and scoring based on recent conversation messages
   */
  async extractAndScoreFromConversation(params: {
    leadId: string;
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  }) {
    const { leadId, messages } = params;

    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        qualificationProfile: true,
        project: true,
      },
    });

    if (!lead) return null;

    const existingData: Record<string, unknown> = (lead.qualificationProfile?.rawData as any) || {};

    // 1. Extract qualification attributes via AI Service (with heuristic fallback)
    const extracted = await this.aiService.extractQualificationData(messages, existingData);

    // 2. Score the profile
    const { score, reason } = this.computeScore(extracted, lead.project);
    extracted.score = score;
    extracted.scoreReason = reason;

    // 3. Calculate completeness (7 key parameters)
    const keyFields = [
      extracted.budget,
      extracted.configuration,
      extracted.preferredLocation,
      extracted.purchaseTimeline,
      extracted.purpose,
      extracted.financingStatus,
      extracted.decisionMakers,
    ];
    const filledCount = keyFields.filter((f) => f !== null && f !== undefined && f !== '').length;
    const completeness = Math.round((filledCount / keyFields.length) * 100);

    // 4. Upsert Qualification Profile
    const profile = await this.prisma.qualificationProfile.upsert({
      where: { leadId },
      create: {
        leadId,
        budget: extracted.budget || null,
        budgetMin: extracted.budgetMin, budgetMax: extracted.budgetMax, currency: 'AED', propertyPreference: extracted.propertyPreference,
        configuration: extracted.configuration || null,
        preferredLocation: extracted.preferredLocation || null,
        purchaseTimeline: extracted.purchaseTimeline || null,
        purpose: extracted.purpose as PurchasePurpose || null,
        financingStatus: extracted.financingStatus as FinancingStatus || null,
        decisionMakers: extracted.decisionMakers || null,
        hasSeenOtherProjects: extracted.hasSeenOtherProjects ?? null,
        score,
        scoreReason: reason,
        completeness,
        rawData: extracted as unknown as Prisma.InputJsonValue,
      },
      update: {
        budget: extracted.budget || undefined,
        budgetMin: extracted.budgetMin ?? undefined, budgetMax: extracted.budgetMax ?? undefined, propertyPreference: extracted.propertyPreference || undefined,
        configuration: extracted.configuration || undefined,
        preferredLocation: extracted.preferredLocation || undefined,
        purchaseTimeline: extracted.purchaseTimeline || undefined,
        purpose: (extracted.purpose as PurchasePurpose) || undefined,
        financingStatus: (extracted.financingStatus as FinancingStatus) || undefined,
        decisionMakers: extracted.decisionMakers || undefined,
        hasSeenOtherProjects: extracted.hasSeenOtherProjects ?? undefined,
        score,
        scoreReason: reason,
        completeness,
        rawData: extracted as unknown as Prisma.InputJsonValue,
      },
    });

    await this.prisma.auditLog.create({ data: { tenantId: lead.tenantId, entityType: 'Lead', entityId: leadId, action: 'QUALIFICATION_UPDATED', details: { score, completeness, budget: profile.budget, propertyPreference: profile.propertyPreference } } });

    // 5. Update Lead Status
    let nextLeadStatus = lead.status;
    if (lead.status === LeadStatus.NEW || lead.status === LeadStatus.QUALIFYING) {
      if (score === QualificationScore.HOT || score === QualificationScore.WARM) {
        nextLeadStatus = LeadStatus.QUALIFIED;
      } else {
        nextLeadStatus = LeadStatus.QUALIFYING;
      }

      await this.prisma.lead.update({
        where: { id: leadId },
        data: { status: nextLeadStatus },
      });
    }

    this.logger.log(`Lead ${leadId} scored ${score} (${completeness}% complete). Reason: ${reason}`);

    // 6. FR-6.3: Trigger Hot Lead Instant Alert to salesperson via WhatsApp
    if (score === QualificationScore.HOT) {
      await this.crmService.triggerHotLeadAlert(leadId, profile);
    }

    // 7. FR-6.1 & FR-6.2: Sync qualified lead to CRM (Zoho, Sheets, Webhook)
    await this.crmService.syncLeadLifecycle('lead.qualified', leadId);

    return { profile, leadStatus: nextLeadStatus };
  }

  /**
   * Deterministic qualification score algorithm for real estate
   */
  private computeScore(
    profile: ExtractedBuyerProfile,
    project: any,
  ): { score: QualificationScore; reason: string } {
    let scoreWeight = 0;
    const reasons: string[] = [];

    // Configuration match (+2)
    if (profile.configuration) {
      scoreWeight += 2;
      reasons.push(`Interested in ${profile.configuration}`);
    }

    // Budget match (+3)
    if (profile.budget) {
      const prices = Array.isArray(project?.configurations) ? project.configurations.map((c: any) => Number(c.startingPrice)).filter((n: number) => Number.isFinite(n) && n > 0) : [];
      const fits = !prices.length || !profile.budgetMax || profile.budgetMax >= Math.min(...prices);
      scoreWeight += fits ? 3 : 0;
      reasons.push(fits ? `Budget specified (${profile.budget})` : 'Budget is below this project’s starting price');
    }

    // Timeline (+3 for immediate/near-term, +1 for medium term)
    if (profile.purchaseTimeline) {
      const lowerT = profile.purchaseTimeline.toLowerCase();
      if (lowerT.includes('immediate') || lowerT.includes('1-3') || lowerT.includes('this month') || lowerT.includes('next month')) {
        scoreWeight += 3;
        reasons.push('Immediate or near-term purchase timeline');
      } else if (lowerT.includes('6') || lowerT.includes('year')) {
        scoreWeight += 1;
        reasons.push('Longer purchase horizon');
      }
    }

    // Purpose & Financing (+2)
    if (profile.financingStatus === 'PRE_APPROVED' || profile.financingStatus === 'CASH') {
      scoreWeight += 2;
      reasons.push('Financing pre-approved / self-funded');
    }
    if (profile.purpose === 'SELF_USE') {
      scoreWeight += 1;
      reasons.push('Primary self-use buyer');
    }

    if (scoreWeight >= 6) {
      return {
        score: QualificationScore.HOT,
        reason: reasons.join('; ') || 'High buying intent with verified parameters.',
      };
    }

    if (scoreWeight >= 3) {
      return {
        score: QualificationScore.WARM,
        reason: reasons.join('; ') || 'Active interest; exploring project specifications.',
      };
    }

    return {
      score: QualificationScore.COLD,
      reason: 'Early discovery phase or missing budget/timeline details.',
    };
  }

  /** Update qualification profile manually */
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

  /** Manually score a profile */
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
      include: { lead: { include: { contact: true, project: true } } },
    });
  }
}
