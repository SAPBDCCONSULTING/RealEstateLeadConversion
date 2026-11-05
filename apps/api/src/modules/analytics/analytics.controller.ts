import { Controller, Get, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('funnel')
  async getFunnel(
    @Query('tenantId') tenantId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.analyticsService.getFunnel(tenantId, startDate, endDate);
  }

  @Get('performance')
  async getPerformance(@Query('tenantId') tenantId?: string) {
    return this.analyticsService.getSourcePerformance(tenantId);
  }

  @Get('sales-team')
  async getSalesTeam(@Query('tenantId') tenantId?: string) {
    return this.analyticsService.getSalespersonPerformance(tenantId);
  }

  @Get('overview')
  async getOverview(@Query('tenantId') tenantId?: string) {
    return this.analyticsService.getOverview(tenantId);
  }

  @Get('dashboard-charts')
  async getDashboardCharts(@Query('tenantId') tenantId?: string) {
    return this.analyticsService.getDashboardCharts(tenantId);
  }
}
