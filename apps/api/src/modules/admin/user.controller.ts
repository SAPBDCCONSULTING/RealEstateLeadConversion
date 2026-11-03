import { Controller, Get, Post, Patch, Param, Body, Query, Logger } from '@nestjs/common';
import { AdminService, CreateUserDto } from './admin.service';
import { UserRole } from '@prisma/client';

@Controller('users')
export class UserController {
  private readonly logger = new Logger(UserController.name);

  constructor(private readonly adminService: AdminService) {}

  @Get()
  async listUsers(
    @Query('tenantId') tenantId?: string,
    @Query('role') role?: UserRole,
  ) {
    return this.adminService.findAllUsers(tenantId, role);
  }

  @Post()
  async createUser(@Body() dto: CreateUserDto) {
    this.logger.log(`Creating user: ${dto.name} (${dto.role})`);
    return this.adminService.createUser(dto);
  }

  @Patch(':id')
  async updateUser(
    @Param('id') id: string,
    @Body() body: { name?: string; phone?: string; role?: UserRole },
  ) {
    this.logger.log(`Updating user ${id}`);
    return this.adminService.updateUser(id, body);
  }
}
