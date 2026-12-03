import { SetMetadata } from '@nestjs/common';
import type { Role } from './session.js';

export const ROLES_KEY = 'roles';

/** Which roles may call a route. Used together with RolesGuard. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
