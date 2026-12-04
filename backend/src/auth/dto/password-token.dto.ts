import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** The one-time token from an invitation or password-reset link. */
export class PasswordTokenDto {
  @Matches(/^[a-f0-9]{64}$/, { message: 'Linkul nu este valid.' })
  token: string;
}

export class SetPasswordDto extends PasswordTokenDto {
  @IsString()
  @MinLength(8, { message: 'Parola trebuie sa aiba cel putin 8 caractere.' })
  @MaxLength(200)
  password: string;
}
