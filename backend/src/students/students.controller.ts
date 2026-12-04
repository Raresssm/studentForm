import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CurrentSession, type SessionClaims } from '../auth/session.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { StudentsService } from './students.service.js';

@ApiTags('students')
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  /** Signed-in students only; the saved email is the verified one from the session. */
  @Post()
  @UseGuards(RolesGuard)
  @Roles('student')
  create(@Body() dto: CreateStudentDto, @CurrentSession() session: SessionClaims) {
    return this.studentsService.create(dto, session.email);
  }
}
