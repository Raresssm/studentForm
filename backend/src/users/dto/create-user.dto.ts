import { Transform } from 'class-transformer';
import { IsEmail, IsIn, MaxLength } from 'class-validator';
import type { StaffRole } from '../user.entity.js';

export class CreateUserDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Adresa de email nu este valida.' })
  @MaxLength(254)
  email: string;

  @IsIn(['admin', 'superadmin'], { message: 'Rolul trebuie sa fie admin sau superadmin.' })
  role: StaffRole;
}
