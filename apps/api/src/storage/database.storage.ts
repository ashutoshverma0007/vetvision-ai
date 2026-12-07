import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { prisma } from '../prisma.js';
import { config } from '@vetvision/config';
import { StorageProvider, SaveFileInput, SaveFileResult } from './storage.interface.js';
import { validateAndPrepareFile } from './storage.utils.js';
import { NotFoundError } from '../errors.js';

/**
 * PostgreSQL-backed binary storage adapter.
 * Persists uploaded scan images inside `file_blobs` so deployments on
 * serverless or ephemeral containers (Vercel, Render) retain files without
 * requiring external S3/R2 buckets or writable local disks.
 */
export class DatabaseStorageAdapter implements StorageProvider {
  public async saveFile(input: SaveFileInput): Promise<SaveFileResult> {
    const { checksum, storageKey } = validateAndPrepareFile(input.buffer, input.mimeType);

    await prisma.fileBlob.create({
      data: {
        storageKey,
        content: input.buffer
      }
    });

    return {
      storageKey,
      sizeBytes: input.buffer.length,
      checksum,
      mimeType: input.mimeType
    };
  }

  public async getFileStream(storageKey: string): Promise<Readable> {
    const buffer = await this.getFileBuffer(storageKey);
    return Readable.from(buffer);
  }

  public async getFileBuffer(storageKey: string): Promise<Buffer> {
    const safeKey = path.basename(storageKey);
    const blob = await prisma.fileBlob.findUnique({
      where: { storageKey: safeKey },
      select: { content: true }
    });

    if (blob) {
      return Buffer.from(blob.content);
    }

    // Fallback check for pre-seeded local files if bundled in local disk dir
    const localCandidate = path.resolve(config.STORAGE_LOCAL_DIR, safeKey);
    if (fs.existsSync(localCandidate)) {
      return fs.promises.readFile(localCandidate);
    }

    throw new NotFoundError('Requested storage asset does not exist');
  }

  public async deleteFile(storageKey: string): Promise<void> {
    const safeKey = path.basename(storageKey);
    await prisma.fileBlob.deleteMany({
      where: { storageKey: safeKey }
    });
  }
}
