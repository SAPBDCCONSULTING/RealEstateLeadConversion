import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { VisitService } from './visit.service';

@Controller('visits')
export class VisitController {
  constructor(private readonly visitService: VisitService) {}

  @Post('requests')
  async createRequest(
    @Body() body: {
      leadId: string;
      projectId: string;
      requestedSlot?: string;
      assignedToId?: string;
    },
  ) {
    return this.visitService.createVisitRequest({
      ...body,
      requestedSlot: body.requestedSlot ? new Date(body.requestedSlot) : undefined,
    });
  }

  @Patch('requests/:id/confirm')
  async confirmRequest(
    @Param('id') id: string,
    @Body() body: { scheduledAt: string; assignedToId?: string },
  ) {
    return this.visitService.confirmVisitRequest(
      id,
      new Date(body.scheduledAt),
      body.assignedToId,
    );
  }

  @Patch('requests/:id/decline')
  async declineRequest(
    @Param('id') id: string,
    @Body() body: { reason: string },
  ) {
    return this.visitService.declineVisitRequest(id, body.reason);
  }

  @Get()
  async findAll(
    @Query('tenantId') tenantId: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.visitService.findVisits({
      tenantId,
      status: status as any,
      projectId,
      page,
      pageSize,
    });
  }

  @Patch(':id/complete')
  async complete(
    @Param('id') id: string,
    @Body() body: { completedById: string; feedback?: string },
  ) {
    return this.visitService.completeVisit(id, body.completedById, body.feedback);
  }

  @Patch(':id/no-show')
  async markNoShow(@Param('id') id: string) {
    return this.visitService.markNoShow(id);
  }
}
