import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** The form fields. The email is not part of the body: it comes from the verification token. */
export class CreateStudentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Numele complet este obligatoriu.' })
  @MaxLength(150, { message: 'Numele complet poate avea cel mult 150 de caractere.' })
  fullName: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Cursul este obligatoriu.' })
  @MaxLength(150, { message: 'Numele cursului poate avea cel mult 150 de caractere.' })
  course: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: 'Observatiile pot avea cel mult 2000 de caractere.' })
  notes?: string;
}
