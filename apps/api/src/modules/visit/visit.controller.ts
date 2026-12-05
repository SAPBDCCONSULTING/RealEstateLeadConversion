import { Controller, Get, Post, Param, Body, Query, Res, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { VisitService } from './visit.service';

@Controller('visits')
export class VisitController {
  constructor(private readonly visitService: VisitService) {}

  /**
   * Get available visit slots for a project
   */
  @Get('slots')
  async getSlots(@Query('projectId') projectId: string) {
    return this.visitService.getAvailableSlots(projectId);
  }

  /**
   * Create a site visit request
   */
  @Post('requests')
  async createRequest(
    @Body()
    body: {
      leadId: string;
      projectId: string;
      requestedSlot?: string;
    },
  ) {
    return this.visitService.createVisitRequest(body);
  }

  /**
   * Salesperson confirms a visit request via API
   */
  @Post('requests/:id/confirm')
  async confirmRequest(
    @Param('id') id: string,
    @Body('salespersonId') salespersonId?: string,
  ) {
    return this.visitService.confirmVisitRequest(id, salespersonId);
  }

  /**
   * Salesperson declines a visit request via API
   */
  @Post('requests/:id/decline')
  async declineRequest(
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.visitService.declineVisitRequest(id, reason);
  }

  /**
   * One-Click Quick Confirm for Salespeople clicking link in WhatsApp
   */
  @Get('requests/:id/quick-confirm')
  async quickConfirm(@Param('id') id: string, @Res() res: Response) {
    try {
      const result = await this.visitService.confirmVisitRequest(id);
      return res.status(HttpStatus.OK).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Visit Confirmed</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body { font-family: -apple-system, system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f0fdf4; }
            .card { background: white; padding: 2rem; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); max-width: 400px; text-align: center; }
            h1 { color: #16a34a; font-size: 1.5rem; margin-bottom: 0.5rem; }
            p { color: #4b5563; line-height: 1.5; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>✅ Visit Confirmed!</h1>
            <p>The site visit request has been confirmed. The buyer has been notified with property directions and your contact details.</p>
          </div>
        </body>
        </html>
      `);
    } catch (err: any) {
      return res.status(HttpStatus.BAD_REQUEST).send(`
        <!DOCTYPE html>
        <html>
        <body style="font-family: system-ui; text-align: center; padding: 2rem;">
          <h2 style="color: #dc2626;">Error confirming visit</h2>
          <p>${err?.message || 'Could not confirm visit'}</p>
        </body>
        </html>
      `);
    }
  }

  /**
   * Mark a visit completed
   */
  @Post(':id/complete')
  async completeVisit(
    @Param('id') id: string,
    @Body() body: { completedById?: string; feedback?: string },
  ) {
    return this.visitService.markVisitCompleted(id, body?.completedById, body?.feedback);
  }

  /**
   * Mark a visit no-show
   */
  @Post(':id/no-show')
  async noShowVisit(
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.visitService.markVisitNoShow(id, body?.reason);
  }

  /**
   * List visits
   */
  @Get()
  async listVisits(
    @Query('tenantId') tenantId: string,
    @Query('status') status?: any,
    @Query('projectId') projectId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.visitService.findVisits({
      tenantId,
      status,
      projectId,
      page: Number(page) > 0 ? Math.floor(Number(page)) : 1,
      pageSize: Number(pageSize) > 0 ? Math.floor(Number(pageSize)) : 20,
    });
  }
}
