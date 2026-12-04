import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CurrentSession, type SessionClaims } from '../auth/session.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { UpdateUserDto } from '../users/dto/update-user.dto.js';
import { UsersService } from '../users/users.service.js';

@ApiTags('users')
@Controller('admin/users')
@UseGuards(RolesGuard)
@Roles('owner')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list() {
    return this.usersService.list();
  }

  @Post()
  create(@Body() dto: CreateUserDto, @CurrentSession() session: SessionClaims) {
    return this.usersService.create(dto, session.email);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentSession() session: SessionClaims,
  ) {
    return this.usersService.update(id, dto, session.email);
  }

  /** Sends a fresh invitation link (e.g. the first one expired). */
  @Post(':id/invite')
  @HttpCode(200)
  resendInvite(@Param('id', ParseUUIDPipe) id: string, @CurrentSession() session: SessionClaims) {
    return this.usersService.resendInvite(id, session.email);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentSession() session: SessionClaims) {
    return this.usersService.remove(id, session.email);
  }
}
