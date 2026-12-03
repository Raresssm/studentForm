import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class PasswordLoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Adresa de email nu este valida.' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Introdu parola.' })
  @MaxLength(200)
  password: string;
}
