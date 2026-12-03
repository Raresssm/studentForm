import { IsUUID } from 'class-validator';

export class CreateDocumentDto {
  @IsUUID()
  studentId: string;
}
