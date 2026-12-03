import { BadRequestException } from '@nestjs/common';

export const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;

/**
 * Detects the image type from the file's magic bytes rather than trusting the
 * client-supplied MIME type. Only PNG and JPEG are accepted because those are
 * the formats that can be embedded in the PDF.
 */
export function detectSignatureMimeType(buffer: Buffer): 'image/png' | 'image/jpeg' {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(png)) return 'image/png';
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  throw new BadRequestException('Semnatura trebuie sa fie o imagine PNG sau JPEG.');
}
