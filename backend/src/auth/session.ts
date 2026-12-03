import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export type Role = 'student' | 'admin' | 'superadmin';

/** What a session token carries. For staff, `sub` is the user id; for students, their email. */
export interface SessionClaims {
  sub: string;
  email: string;
  role: Role;
}

export type RequestWithSession = Request & { session?: SessionClaims };

/** The signed-in user, set by RolesGuard. */
export const CurrentSession = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<RequestWithSession>().session as SessionClaims,
);
