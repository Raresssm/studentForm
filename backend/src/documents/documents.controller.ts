import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CurrentSession, type SessionClaims } from '../auth/session.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { SignDocumentDto } from './dto/sign-document.dto.js';
import { DocumentsService } from './documents.service.js';
import { MAX_SIGNATURE_BYTES } from './signature-image.js';

@ApiTags('documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  /** Generates the PDF for the signed-in student's form. */
  @Post()
  @UseGuards(RolesGuard)
  @Roles('student')
  generate(@Body() dto: CreateDocumentDto, @CurrentSession() session: SessionClaims) {
    return this.documentsService.generate(dto.studentId, session.email);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.findOne(id);
  }

  /** Streams the PDF inline so the browser can show it in a viewer. */
  @Get(':id/pdf')
  async pdf(@Param('id', ParseUUIDPipe) id: string) {
    const { pdf, filename } = await this.documentsService.getPdf(id);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `inline; filename="${filename}"`,
    });
  }

  /** The signed-in student signs their own document: a multipart image file named "signature". */
  @Post(':id/signature')
  @UseGuards(RolesGuard)
  @Roles('student')
  @UseInterceptors(FileInterceptor('signature', { limits: { fileSize: MAX_SIGNATURE_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['signature'],
      properties: {
        signature: { type: 'string', format: 'binary', description: 'PNG or JPEG, at most 2 MB' },
        source: { type: 'string', enum: ['upload', 'drawn'] },
      },
    },
  })
  sign(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: SignDocumentDto,
    @CurrentSession() session: SessionClaims,
  ) {
    return this.documentsService.sign(id, file?.buffer, dto.source ?? 'upload', session.email);
  }
}
