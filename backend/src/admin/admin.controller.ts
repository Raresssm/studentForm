import { ApiTags } from '@nestjs/swagger';
import { Controller, Get, Param, ParseUUIDPipe, StreamableFile, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { DocumentsService } from '../documents/documents.service.js';

@ApiTags('admin')
@Controller('admin/documents')
@UseGuards(RolesGuard)
@Roles('admin', 'owner')
export class AdminController {
  constructor(private readonly documentsService: DocumentsService) {}

  /** All signed documents, newest first, with their student. */
  @Get()
  list() {
    return this.documentsService.listSigned();
  }

  @Get(':id/download')
  async download(@Param('id', ParseUUIDPipe) id: string) {
    const { pdf, filename } = await this.documentsService.getPdf(id, true);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get(':id/signature')
  async signature(@Param('id', ParseUUIDPipe) id: string) {
    const { image, mimeType } = await this.documentsService.getSignature(id);
    return new StreamableFile(image, { type: mimeType });
  }
}
