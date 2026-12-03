import { IsIn, IsOptional } from 'class-validator';

export class SignDocumentDto {
  /** Whether the image was drawn on the site or uploaded. Defaults to "upload". */
  @IsOptional()
  @IsIn(['upload', 'drawn'])
  source?: 'upload' | 'drawn';
}
