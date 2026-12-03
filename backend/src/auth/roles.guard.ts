import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import { ROLES_KEY } from './roles.decorator.js';
import type { RequestWithSession, Role, SessionClaims } from './session.js';

/**
 * Requires a valid session token (Authorization: Bearer) whose role is one of those named
 * with @Roles. Staff accounts are re-checked against the database on every request, so a
 * deactivated or demoted admin loses access at once, not when their token expires.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed =
      this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [context.getHandler(), context.getClass()]) ?? [];
    const request = context.switchToHttp().getRequest<RequestWithSession>();

    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Conecteaza-te pentru a continua.');

    let session: SessionClaims;
    try {
      session = await this.jwt.verifyAsync<SessionClaims>(token);
    } catch {
      throw new UnauthorizedException('Sesiunea a expirat. Conecteaza-te din nou.');
    }

    if (session.role !== 'student') {
      const user = await this.users.findActiveByEmail(session.email);
      if (!user) throw new UnauthorizedException('Contul tau nu mai are acces.');
      session = { ...session, role: user.role };
    }
    if (allowed.length && !allowed.includes(session.role)) {
      throw new ForbiddenException('Nu ai acces la aceasta pagina.');
    }

    request.session = session;
    return true;
  }
}
