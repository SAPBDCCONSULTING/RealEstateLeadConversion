import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { BillingEventType, BillingEventStatus, InvoiceStatus } from '@prisma/client';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private readonly visitFee: number;
  private readonly gstRate: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.visitFee = this.configService.get<number>('VISIT_FEE_AED', 500);
    this.gstRate = this.configService.get<number>('BILLING_TAX_RATE', 0);
  }

  /** Create a billing event for a completed visit */
  async createVisitBillingEvent(tenantId: string, visitId: string) {
    return this.prisma.billingEvent.create({
      data: {
        tenantId,
        visitId,
        type: BillingEventType.VISIT_FEE,
        amount: this.visitFee,
        currency: 'AED',
        status: BillingEventStatus.PENDING,
      },
    });
  }

  /** Generate an invoice for a billing period */
  async generateInvoice(tenantId: string, periodStart: Date, periodEnd: Date) {
    // Find all pending billing events in the period
    const events = await this.prisma.billingEvent.findMany({
      where: {
        tenantId,
        status: BillingEventStatus.PENDING,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
    });

    const visitFeeTotal = events
      .filter((e) => e.type === BillingEventType.VISIT_FEE)
      .reduce((sum, e) => sum + e.amount, 0);

    const visitCount = events.filter((e) => e.type === BillingEventType.VISIT_FEE).length;
    const gstAmount = visitFeeTotal * this.gstRate;
    const totalAmount = visitFeeTotal + gstAmount;

    const invoice = await this.prisma.invoice.create({
      data: {
        tenantId,
        periodStart,
        periodEnd,
        visitFeeTotal,
        visitCount,
        gstAmount,
        totalAmount,
        status: InvoiceStatus.DRAFT,
      },
    });

    // Link billing events to invoice
    await this.prisma.billingEvent.updateMany({
      where: { id: { in: events.map((e) => e.id) } },
      data: { invoiceId: invoice.id, status: BillingEventStatus.INVOICED },
    });

    return invoice;
  }

  /** List invoices for a tenant */
  async findInvoices(tenantId: string) {
    return this.prisma.invoice.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Mark invoice as paid */
  async markPaid(invoiceId: string) {
    return this.prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: InvoiceStatus.PAID, paidAt: new Date() },
    });
  }

  /**
   * Task 2.15: Track billable visits with audit trail (FR-9.2)
   */
  async findBillingEvents(tenantId?: string) {
    return this.prisma.billingEvent.findMany({
      where: {
        ...(tenantId && { tenantId }),
      },
      include: {
        tenant: { select: { id: true, name: true } },
        invoice: { select: { id: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /**
   * Billing summary for dashboard
   */
  async getBillingSummary(tenantId?: string) {
    const where: any = { ...(tenantId && { tenantId }) };

    const events = await this.prisma.billingEvent.findMany({
      where,
    });

    const pendingEvents = events.filter((e) => e.status === BillingEventStatus.PENDING);
    const pendingAmount = pendingEvents.reduce((sum, e) => sum + e.amount, 0);
    const totalVisitsCount = events.length;
    const subscriptionBasePrice = 4999; // Synthetic monthly POC fee
    const subtotal = subscriptionBasePrice + pendingAmount;
    const estimatedGst = Math.round(subtotal * this.gstRate);
    const estimatedTotal = subtotal + estimatedGst;

    return {
      totalVisitsCount,
      pendingVisitsCount: pendingEvents.length,
      pendingVisitFees: pendingAmount,
      subscriptionPlan: 'Developer Pro Tier',
      subscriptionMonthlyFee: subscriptionBasePrice,
      currency: 'AED',
      gstRate: `${this.gstRate * 100}%`,
      estimatedGst,
      estimatedCurrentMonthTotal: estimatedTotal,
      perVisitFee: this.visitFee,
    };
  }
}
