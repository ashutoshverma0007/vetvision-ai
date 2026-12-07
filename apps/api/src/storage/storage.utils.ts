import crypto from 'crypto';
import { BadRequestError } from '../errors.js';

export interface ValidatedFileMeta {
  extension: string;
  checksum: string;
  storageKey: string;
}

/**
 * Inspects file magic bytes (JPEG, PNG, WEBP), computes SHA-256 checksum,
 * and mints an isolated UUID storage key.
 */
export function validateAndPrepareFile(buffer: Buffer, mimeType: string): ValidatedFileMeta {
  if (buffer.length < 12) {
    throw new BadRequestError('File buffer too small to determine format');
  }

  let extension: string | null = null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    extension = '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    extension = '.png';
  }
  // WEBP: RIFF .... WEBP
  else if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    extension = '.webp';
  }

  if (!extension) {
    throw new BadRequestError(
      `File header does not match accepted image types (JPEG, PNG, WEBP). Detected: ${mimeType}`
    );
  }

  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  const storageKey = `${crypto.randomUUID()}${extension}`;

  return { extension, checksum, storageKey };
}
