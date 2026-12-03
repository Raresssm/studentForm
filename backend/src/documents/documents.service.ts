import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { StudentsService } from '../students/students.service.js';
import { StudentDocument } from './document.entity.js';
import { PdfService } from './pdf.service.js';
import { detectSignatureMimeType } from './signature-image.js';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(StudentDocument) private readonly documents: Repository<StudentDocument>,
    private readonly students: StudentsService,
    private readonly pdf: PdfService,
  ) {}

  async generate(studentId: string, email: string) {
    const student = await this.students.findOne(studentId);
    if (student.email !== email) throw new ForbiddenException('Formularul nu iti apartine.');
    // Save first so the document has its id and generation date to print on the PDF.
    const document = await this.documents.save(
      this.documents.create({ studentId: student.id, pdf: Buffer.alloc(0) }),
    );
    document.pdf = await this.pdf.render({
      documentId: document.id,
      ...student,
      generatedAt: document.generatedAt,
    });
    await this.documents.update(document.id, { pdf: document.pdf });
    return this.findOne(document.id);
  }

  async findOne(id: string) {
    const document = await this.documents.findOne({ where: { id }, relations: { student: true } });
    if (!document) throw new NotFoundException('Documentul nu a fost gasit.');
    return this.toView(document);
  }

  async sign(id: string, image: Buffer | undefined, source: 'upload' | 'drawn', email: string) {
    if (!image?.length) throw new BadRequestException('Lipseste imaginea semnaturii.');
    const mimeType = detectSignatureMimeType(image);

    const document = await this.documents.findOne({ where: { id }, relations: { student: true } });
    if (!document) throw new NotFoundException('Documentul nu a fost gasit.');
    if (document.student.email !== email) throw new ForbiddenException('Documentul nu iti apartine.');
    if (document.signedAt) throw new ConflictException('Documentul este deja semnat.');

    const signedAt = new Date();
    let pdf: Buffer;
    try {
      pdf = await this.pdf.render({
        documentId: document.id,
        ...document.student,
        generatedAt: document.generatedAt,
        signature: { image, signedAt },
      });
    } catch {
      // pdfkit throws on images it cannot decode (e.g. a truncated or corrupt file).
      throw new BadRequestException('Imaginea semnaturii nu a putut fi procesata.');
    }

    // The signedAt IS NULL condition guards against two concurrent sign requests.
    const result = await this.documents.update(
      { id, signedAt: IsNull() },
      { pdf, signature: image, signatureMimeType: mimeType, signatureSource: source, signedAt },
    );
    if (!result.affected) throw new ConflictException('Documentul este deja semnat.');
    return this.findOne(id);
  }

  async getPdf(id: string, onlySigned = false) {
    const document = await this.documents.findOne({
      where: { id, ...(onlySigned ? { signedAt: Not(IsNull()) } : {}) },
      select: { id: true, pdf: true, signedAt: true },
      relations: { student: true },
    });
    if (!document) throw new NotFoundException('Documentul nu a fost gasit.');
    return { pdf: document.pdf, filename: this.filename(document) };
  }

  async getSignature(id: string) {
    const document = await this.documents.findOne({
      where: { id, signedAt: Not(IsNull()) },
      select: { id: true, signature: true, signatureMimeType: true },
    });
    if (!document?.signature) throw new NotFoundException('Semnatura nu a fost gasita.');
    return { image: document.signature, mimeType: document.signatureMimeType ?? 'image/png' };
  }

  async listSigned() {
    const documents = await this.documents.find({
      where: { signedAt: Not(IsNull()) },
      relations: { student: true },
      order: { signedAt: 'DESC' },
    });
    return documents.map((document) => this.toView(document));
  }

  private filename(document: StudentDocument) {
    const name = document.student.fullName
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    return `document-${name || 'student'}-${document.id.slice(0, 8)}${document.signedAt ? '-semnat' : ''}.pdf`;
  }

  private toView(document: StudentDocument) {
    return {
      id: document.id,
      generatedAt: document.generatedAt,
      signedAt: document.signedAt,
      signed: document.signedAt !== null,
      signatureSource: document.signatureSource,
      student: document.student,
    };
  }
}
