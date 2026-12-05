import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { LeadService } from './lead.service';

@Controller('leads')
export class LeadController {
  constructor(private readonly leadService: LeadService) {}

  @Post()
  async create(
    @Body()
    body: {
      tenantId: string;
      phone: string;
      name?: string;
      email?: string;
      source: string;
      projectId?: string;
      sourceDetail?: Record<string, unknown>;
    },
  ) {
    return this.leadService.createLead(body);
  }

  @Get()
  async findAll(
    @Query('tenantId') tenantId: string,
    @Query('status') status?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.leadService.findAll({
      tenantId,
      status: status as any,
      assignedToId,
      page: Number(page) > 0 ? Math.floor(Number(page)) : 1,
      pageSize: Number(pageSize) > 0 ? Math.floor(Number(pageSize)) : 20,
    });
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Query('tenantId') tenantId: string,
  ) {
    return this.leadService.findById(id, tenantId);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: { tenantId: string; status: string },
  ) {
    return this.leadService.updateStatus(id, body.tenantId, body.status as any);
  }

  @Patch(':id/assign')
  async assign(
    @Param('id') id: string,
    @Body() body: { tenantId: string; userId: string },
  ) {
    return this.leadService.assignTo(id, body.tenantId, body.userId);
  }
}
