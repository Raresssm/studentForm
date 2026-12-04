import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { ConfirmCodeDto } from './dto/confirm-code.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { PasswordTokenDto, SetPasswordDto } from './dto/password-token.dto.js';
import { RequestCodeDto } from './dto/request-code.dto.js';
import { StaffLoginDto } from './dto/staff-login.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** Public settings: the student email domain and the demo reset intervals. */
  @Get('config')
  config() {
    return this.authService.publicConfig();
  }

  /** Students: emails a 6-digit sign-in code. */
  @Post('request-code')
  @HttpCode(200)
  requestCode(@Body() dto: RequestCodeDto) {
    return this.authService.requestCode(dto.email);
  }

  /** Students: exchanges a correct code for a session token. */
  @Post('confirm-code')
  @HttpCode(200)
  confirmCode(@Body() dto: ConfirmCodeDto) {
    return this.authService.confirmCode(dto.email, dto.code);
  }

  /** Staff: email and password. */
  @Post('staff-login')
  @HttpCode(200)
  staffLogin(@Body() dto: StaffLoginDto) {
    return this.authService.staffLogin(dto.email, dto.password);
  }

  /** Staff: emails a password-reset link. */
  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  /** Staff: checks an invitation or reset link before showing the form. */
  @Post('password-link')
  @HttpCode(200)
  checkPasswordLink(@Body() dto: PasswordTokenDto) {
    return this.authService.checkPasswordToken(dto.token);
  }

  /** Staff: sets the password from an invitation or reset link, and signs in. */
  @Post('set-password')
  @HttpCode(200)
  setPassword(@Body() dto: SetPasswordDto) {
    return this.authService.setPassword(dto.token, dto.password);
  }
}
