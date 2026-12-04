import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import type { StaffRole } from '../user.entity.js';

export class UpdateUserDto {
  @IsOptional()
  @IsIn(['admin', 'owner'], { message: 'Rolul trebuie sa fie admin sau owner.' })
  role?: StaffRole;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
