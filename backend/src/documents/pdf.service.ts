import { Injectable } from '@nestjs/common';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';

const require = createRequire(import.meta.url);
// The standard PDF fonts can't encode Romanian diacritics (ă, ș, ț), so embed a Unicode TTF.
const FONT_REGULAR = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
const FONT_BOLD = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');

const LOREM = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.',
];

export interface PdfInput {
  documentId: string;
  fullName: string;
  email: string;
  course: string;
  notes: string | null;
  generatedAt: Date;
  signature?: { image: Buffer; signedAt: Date };
}

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Bucharest',
  }).format(date);

@Injectable()
export class PdfService {
  /**
   * Renders the student document. Called once without a signature when the
   * document is generated, and again with the signature when it is signed, so
   * both versions share the same layout.
   */
  render(input: PdfInput): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 56,
        info: { Title: `Document student - ${input.fullName}`, Author: 'Declaratii Studenti' },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.registerFont('regular', FONT_REGULAR);
      doc.registerFont('bold', FONT_BOLD);

      const left = doc.page.margins.left;
      const width = doc.page.width - left - doc.page.margins.right;

      // Header
      doc.font('bold').fontSize(18).fillColor('#111827').text('Declarație de participare la curs', {
        align: 'center',
      });
      doc.moveDown(0.3);
      doc
        .font('regular')
        .fontSize(9)
        .fillColor('#6b7280')
        .text(`Nr. document: ${input.documentId}`, { align: 'center' })
        .text(`Generat la: ${formatDate(input.generatedAt)}`, { align: 'center' });
      doc.moveDown(1);
      doc.moveTo(left, doc.y).lineTo(left + width, doc.y).strokeColor('#d1d5db').stroke();
      doc.moveDown(1);

      // Student data
      doc.font('bold').fontSize(12).fillColor('#111827').text('Date student', left);
      doc.moveDown(0.4);
      const rows: [string, string][] = [
        ['Nume complet', input.fullName],
        ['Email', input.email],
        ['Curs', input.course],
      ];
      if (input.notes) rows.push(['Observații', input.notes]);
      for (const [label, value] of rows) {
        const y = doc.y;
        doc.font('bold').fontSize(10).fillColor('#374151').text(`${label}:`, left, y, { width: 110 });
        doc.font('regular').fillColor('#111827').text(value, left + 115, y, { width: width - 115 });
        doc.moveDown(0.4);
      }
      doc.moveDown(0.8);

      // Body
      doc.font('regular').fontSize(10.5).fillColor('#111827');
      doc.text(
        `Subsemnatul/Subsemnata ${input.fullName}, înscris(ă) la cursul „${input.course}”, declar următoarele:`,
        left,
        doc.y,
        { width, align: 'justify' },
      );
      doc.moveDown(0.6);
      for (const paragraph of LOREM) {
        doc.text(paragraph, { width, align: 'justify' });
        doc.moveDown(0.6);
      }

      // Signature block, kept together on one page
      const blockHeight = 130;
      if (doc.y + blockHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();
      doc.moveDown(1);
      const sigX = left + width - 220;
      const sigTop = doc.y;
      doc.font('bold').fontSize(10).fillColor('#374151').text('Semnătura studentului:', sigX, sigTop);
      const boxTop = sigTop + 18;
      if (input.signature) {
        doc.image(input.signature.image, sigX, boxTop, { fit: [220, 70], valign: 'center' });
      }
      doc
        .moveTo(sigX, boxTop + 75)
        .lineTo(sigX + 220, boxTop + 75)
        .strokeColor('#9ca3af')
        .stroke();
      doc
        .font('regular')
        .fontSize(9)
        .fillColor('#6b7280')
        .text(
          input.signature ? `Semnat la: ${formatDate(input.signature.signedAt)}` : 'Document nesemnat',
          sigX,
          boxTop + 80,
          { width: 220 },
        );

      doc.end();
    });
  }
}
