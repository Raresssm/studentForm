import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { AdminController } from './admin.controller.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [AdminController, UsersController],
})
export class AdminModule {}
