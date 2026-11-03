import { Controller, Get, Post, Patch, Param, Body, Logger } from '@nestjs/common';
import { AdminService, CreateTenantDto } from './admin.service';

@Controller('tenants')
export class TenantController {
  private readonly logger = new Logger(TenantController.name);

  constructor(private readonly adminService: AdminService) {}

  @Get()
  async listTenants() {
    return this.adminService.findAllTenants();
  }

  @Get(':id')
  async getTenant(@Param('id') id: string) {
    return this.adminService.findTenantById(id);
  }

  @Post()
  async createTenant(@Body() dto: CreateTenantDto) {
    this.logger.log(`Creating new tenant: ${dto.name} (${dto.slug})`);
    return this.adminService.createTenant(dto);
  }

  @Patch(':id/settings')
  async updateSettings(
    @Param('id') id: string,
    @Body() settings: Record<string, unknown>,
  ) {
    this.logger.log(`Updating configuration settings for tenant ${id}`);
    return this.adminService.updateTenantSettings(id, settings);
  }
}
