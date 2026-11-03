import { Controller, Get, Post, Put, Delete, Param, Body, Query, Logger } from '@nestjs/common';
import { AdminService, CreateProjectDto } from './admin.service';

@Controller('projects')
export class ProjectController {
  private readonly logger = new Logger(ProjectController.name);

  constructor(private readonly adminService: AdminService) {}

  @Get()
  async listProjects(@Query('tenantId') tenantId?: string) {
    return this.adminService.findAllProjects(tenantId);
  }

  @Get(':id')
  async getProject(@Param('id') id: string) {
    return this.adminService.findProjectById(id);
  }

  @Post()
  async createProject(@Body() dto: CreateProjectDto) {
    this.logger.log(`Creating project: ${dto.name} for tenant ${dto.tenantId}`);
    return this.adminService.createProject(dto);
  }

  @Put(':id')
  async updateProject(
    @Param('id') id: string,
    @Body() dto: Partial<CreateProjectDto>,
  ) {
    this.logger.log(`Updating project ${id}`);
    return this.adminService.updateProject(id, dto);
  }

  @Delete(':id')
  async deleteProject(@Param('id') id: string) {
    this.logger.log(`Deactivating project ${id}`);
    return this.adminService.deleteProject(id);
  }
}
