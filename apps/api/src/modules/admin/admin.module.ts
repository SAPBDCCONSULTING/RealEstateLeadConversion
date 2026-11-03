import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AdminService } from './admin.service';
import { TenantController } from './tenant.controller';
import { ProjectController } from './project.controller';
import { UserController } from './user.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [TenantController, ProjectController, UserController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
