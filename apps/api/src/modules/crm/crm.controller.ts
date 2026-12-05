import { Controller, Post, Get, Param, Body, Query, Logger } from '@nestjs/common';
import { CrmService } from './crm.service';
import { PrismaService } from '../database/prisma.service';

@Controller('crm')
export class CrmController {
  private readonly logger = new Logger(CrmController.name);

  constructor(
    private readonly crmService: CrmService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Manually trigger CRM sync for a lead
   */
  @Post('sync/:leadId')
  async triggerSync(
    @Param('leadId') leadId: string,
    @Body('event') event: string = 'lead.qualified',
  ) {
    this.logger.log(`Manual CRM sync requested for lead ${leadId}`);
    return this.crmService.syncLeadLifecycle(event as any, leadId);
  }

  /**
   * Test hot lead alert dispatch
   */
  @Post('test-alert/:leadId')
  async testHotAlert(@Param('leadId') leadId: string) {
    await this.crmService.triggerHotLeadAlert(leadId);
    return { status: 'alert_dispatched', leadId };
  }

  /**
   * Get CRM sync audit logs
   */
  @Get('logs')
  async getCrmLogs(
    @Query('tenantId') tenantId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(tenantId && { tenantId }),
        action: { startsWith: 'CRM_SYNC' },
      },
      orderBy: { createdAt: 'desc' },
      take: Number(limit) > 0 ? Math.floor(Number(limit)) : 20,
    });
  }
}
