import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UaeController, UaeSessionGuard } from './uae.controller';
@Module({ imports: [AuthModule], controllers: [UaeController], providers: [UaeSessionGuard] })
export class UaeModule {}
