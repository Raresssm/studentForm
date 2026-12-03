import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailVerification } from '../auth/email-verification.entity.js';
import { Student } from '../students/student.entity.js';
import { UsersModule } from '../users/users.module.js';
import { AppState } from './app-state.entity.js';
import { ResetService } from './reset.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Student, EmailVerification, AppState]), UsersModule],
  providers: [ResetService],
  exports: [ResetService],
})
export class ResetModule {}
