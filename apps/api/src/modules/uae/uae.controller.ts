import { Controller, Get, Post, Param, Query, Body, Req, UseGuards, Injectable, CanActivate, ExecutionContext, UnauthorizedException, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class UaeSessionGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync(token);
      req.user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!req.user?.isActive) throw new Error('Inactive user');
    } catch { throw new UnauthorizedException(); }
    return true;
  }
}

@Controller('uae')
@UseGuards(UaeSessionGuard)
export class UaeController {
  constructor(private readonly prisma: PrismaService) {}
  private tenant(req: any, selected?: string): string | undefined {
    if (req.user.role === 'PLATFORM_ADMIN') return selected || undefined;
    if (selected && selected !== req.user.tenantId) throw new ForbiddenException();
    return req.user.tenantId;
  }
  private async lead(req: any, id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, tenantId: this.tenant(req) }, include: { contact: true, project: true, qualificationProfile: true } });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }
  @Get('leads')
  async leads(@Req() req: any, @Query('tenantId') selected?: string, @Query('preference') preference?: string) {
    if (preference && !['OFF_PLAN','READY','EITHER'].includes(preference)) throw new BadRequestException('Invalid property preference');
    const leads = await this.prisma.lead.findMany({ where: { tenantId: this.tenant(req, selected), ...(preference ? { qualificationProfile: { propertyPreference: preference } } : {}) }, include: { contact: true, project: true, qualificationProfile: true }, orderBy: { createdAt: 'desc' }, take: 100 });
    return leads.map(l => ({ ...l, goldenVisaInterest: (l.qualificationProfile?.budgetMax || 0) >= 2_000_000 ? 'POTENTIAL_INTEREST_REQUIRES_REVIEW' : 'NOT_INDICATED' }));
  }
  @Get('leads/:id/timeline')
  async timeline(@Req() req: any, @Param('id') id: string) {
    const lead = await this.lead(req, id);
    const [messages, requests, visits, audits] = await Promise.all([
      this.prisma.message.findMany({ where: { conversation: { leadId: id } }, orderBy: { createdAt: 'asc' } }),
      this.prisma.visitRequest.findMany({ where: { leadId: id } }),
      this.prisma.visit.findMany({ where: { leadId: id } }),
      this.prisma.auditLog.findMany({ where: { tenantId: lead.tenantId, entityId: id }, orderBy: { createdAt: 'asc' } }),
    ]);
    return [ { at: lead.createdAt, type: 'INQUIRY', text: `${lead.contact.name || 'Buyer'} enquired about ${lead.project?.name || 'a property'}` },
      ...messages.map(m => ({ at: m.createdAt, type: m.sender, text: m.content })),
      ...requests.map(v => ({ at: v.createdAt, type: 'VISIT_REQUESTED', text: `Request ${v.id}` })),
      ...requests.filter(v => v.confirmedAt).map(v => ({ at: v.confirmedAt!, type: 'VISIT_CONFIRMED', text: v.requestedSlot?.toISOString() || 'Consultant confirmation' })),
      ...visits.filter(v => v.completedAt).map(v => ({ at: v.completedAt!, type: 'VISIT_COMPLETED', text: v.feedback || 'Completed' })),
      ...audits.map(a => ({ at: a.createdAt, type: a.action, text: JSON.stringify(a.details) })),
    ].sort((a,b) => a.at.getTime() - b.at.getTime());
  }
  @Get('quality')
  async quality(@Req() req: any, @Query('tenantId') selected?: string) {
    const messages = await this.prisma.message.findMany({ where: { sender: 'AI_AGENT', conversation: { lead: { tenantId: this.tenant(req, selected) } }, metadata: { path: ['qualityFlag'], not: '' } }, include: { conversation: { include: { lead: { include: { contact: true, project: true } } } } }, orderBy: { createdAt: 'desc' }, take: 100 });
    return messages.filter(m => !!(m.metadata as any)?.qualityFlag);
  }
  @Get('leaderboard')
  async leaderboard(@Req() req: any, @Query('tenantId') selected?: string) {
    const reps = await this.prisma.user.findMany({ where: { tenantId: this.tenant(req, selected), isActive: true, role: { in: ['SALES_EXECUTIVE','SALES_MANAGER'] } }, include: { assignedVisits: true, assignedLeads: { include: { conversations: { include: { messages: { orderBy: { createdAt: 'asc' } } } } } } } });
    return reps.map(rep => {
      const times: number[] = [];
      for (const lead of rep.assignedLeads) for (const conversation of lead.conversations) {
        const buyer = conversation.messages.find(m => m.sender === 'BUYER');
        const human = conversation.messages.find(m => m.sender === 'SALESPERSON' && buyer && m.createdAt >= buyer.createdAt);
        if (buyer && human) times.push((human.createdAt.getTime() - buyer.createdAt.getTime()) / 1000);
      }
      return { id: rep.id, name: rep.name, assignedLeads: rep.assignedLeads.length, confirmedVisits: rep.assignedVisits.filter(v => ['UPCOMING','REMINDER_SENT','COMPLETED'].includes(v.status)).length, completedVisits: rep.assignedVisits.filter(v => v.status === 'COMPLETED').length, conversions: rep.assignedLeads.filter(l => l.status === 'CONVERTED').length, averageFirstHumanResponseSeconds: times.length ? Math.round(times.reduce((a,b) => a+b,0)/times.length) : null, responseSamples: times.length };
    }).sort((a,b) => b.conversions-a.conversions || b.confirmedVisits-a.confirmedVisits || (a.averageFirstHumanResponseSeconds ?? Infinity)-(b.averageFirstHumanResponseSeconds ?? Infinity));
  }
  @Post('leads/:id/mortgage')
  async mortgage(@Req() req: any, @Param('id') id: string, @Body() body: { consent?: boolean; monthlyIncome?: number; propertyValue?: number; downPayment?: number }) {
    const lead = await this.lead(req,id);
    if (body.consent !== true) throw new BadRequestException('Buyer consent is required.');
    const income = Number(body.monthlyIncome), value = Number(body.propertyValue), deposit = Number(body.downPayment);
    if (![income,value,deposit].every(Number.isFinite) || income <= 0 || value <= 0 || deposit < 0 || deposit >= value) throw new BadRequestException('Provide valid AED income, property value and down payment.');
    const result = { provider: 'POC_SIMULATOR', status: 'ADVISOR_REVIEW_REQUIRED', indicativeLoanAmount: value-deposit, currency: 'AED', note: 'Synthetic calculation only. No bank contacted and no approval or affordability decision made.' };
    await this.prisma.auditLog.create({ data: { tenantId: lead.tenantId, userId: req.user.id, entityType: 'Lead', entityId: id, action: 'MORTGAGE_SIMULATION_REQUESTED', details: result } });
    return result;
  }
}
