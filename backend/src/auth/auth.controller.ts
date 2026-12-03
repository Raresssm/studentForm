import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { ConfirmCodeDto } from './dto/confirm-code.dto.js';
import { PasswordLoginDto } from './dto/password-login.dto.js';
import { RequestCodeDto } from './dto/request-code.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** The email domains, and whether the default admin's password box should show. */
  @Get('config')
  config() {
    return this.authService.publicConfig();
  }

  /** Emails a 6-digit sign-in code. */
  @Post('request-code')
  @HttpCode(200)
  requestCode(@Body() dto: RequestCodeDto) {
    return this.authService.requestCode(dto.email);
  }

  /** Exchanges a correct code for a session token with the person's role. */
  @Post('confirm-code')
  @HttpCode(200)
  confirmCode(@Body() dto: ConfirmCodeDto) {
    return this.authService.confirmCode(dto.email, dto.code);
  }

  /** Password sign-in for the default super-admin only. */
  @Post('password')
  @HttpCode(200)
  password(@Body() dto: PasswordLoginDto) {
    return this.authService.passwordLogin(dto.email, dto.password);
  }

}
