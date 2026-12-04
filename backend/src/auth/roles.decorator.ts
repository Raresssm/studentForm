import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { Role } from './session.js';

export const ROLES_KEY = 'roles';

/** Which roles may call a route. Used together with RolesGuard; also marks the route as needing a token in the API docs. */
export const Roles = (...roles: Role[]) => applyDecorators(SetMetadata(ROLES_KEY, roles), ApiBearerAuth());
