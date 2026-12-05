import { Controller, Get, Post, Patch, Param, Body, Query } from '@nestjs/common';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('events/visit')
  async createVisitEvent(
    @Body() body: { tenantId: string; visitId: string },
  ) {
    return this.billingService.createVisitBillingEvent(body.tenantId, body.visitId);
  }

  @Post('invoices/generate')
  async generateInvoice(
    @Body() body: { tenantId: string; periodStart: string; periodEnd: string },
  ) {
    return this.billingService.generateInvoice(
      body.tenantId,
      new Date(body.periodStart),
      new Date(body.periodEnd),
    );
  }

  @Get('invoices')
  async findInvoices(@Query('tenantId') tenantId?: string) {
    return this.billingService.findInvoices(tenantId || '');
  }

  @Get('events')
  async findEvents(@Query('tenantId') tenantId?: string) {
    return this.billingService.findBillingEvents(tenantId);
  }

  @Get('summary')
  async getSummary(@Query('tenantId') tenantId?: string) {
    return this.billingService.getBillingSummary(tenantId);
  }

  @Patch('invoices/:id/paid')
  async markPaid(@Param('id') id: string) {
    return this.billingService.markPaid(id);
  }
}
