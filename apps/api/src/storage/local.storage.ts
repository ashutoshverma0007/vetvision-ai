import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import { StorageProvider, SaveFileInput, SaveFileResult } from './storage.interface.js';
import { validateAndPrepareFile } from './storage.utils.js';
import { BadRequestError, NotFoundError } from '../errors.js';
import { config } from '@vetvision/config';

export class LocalStorageAdapter implements StorageProvider {
  private baseDir: string;

  constructor(customDir?: string) {
    const preferred = path.resolve(customDir || config.STORAGE_LOCAL_DIR);
    try {
      if (!fs.existsSync(preferred)) {
        fs.mkdirSync(preferred, { recursive: true });
      }
      this.baseDir = preferred;
    } catch {
      // Read-only container filesystems (e.g. serverless) fall back safely to OS temp directory
      const fallback = path.join(os.tmpdir(), 'vetvision-storage');
      if (!fs.existsSync(fallback)) {
        fs.mkdirSync(fallback, { recursive: true });
      }
      this.baseDir = fallback;
    }
  }

  public async saveFile(input: SaveFileInput): Promise<SaveFileResult> {
    const { checksum, storageKey } = validateAndPrepareFile(input.buffer, input.mimeType);
    const targetPath = this.resolvePath(storageKey);

    await fs.promises.writeFile(targetPath, input.buffer);

    return {
      storageKey,
      sizeBytes: input.buffer.length,
      checksum,
      mimeType: input.mimeType
    };
  }

  public getAbsolutePath(storageKey: string): string {
    return this.resolvePath(storageKey);
  }

  public async getFileStream(storageKey: string): Promise<Readable> {
    const targetPath = this.resolvePath(storageKey);
    if (!fs.existsSync(targetPath)) {
      throw new NotFoundError('Requested storage asset does not exist');
    }
    return fs.createReadStream(targetPath);
  }

  public async getFileBuffer(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolvePath(storageKey);
    if (!fs.existsSync(targetPath)) {
      throw new NotFoundError('Requested storage asset does not exist');
    }
    return fs.promises.readFile(targetPath);
  }

  public async deleteFile(storageKey: string): Promise<void> {
    const targetPath = this.resolvePath(storageKey);
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath);
    }
  }

  private resolvePath(storageKey: string): string {
    // Prevent any directory traversal
    const safeKey = path.basename(storageKey);
    const resolved = path.resolve(this.baseDir, safeKey);
    if (!resolved.startsWith(this.baseDir)) {
      throw new BadRequestError('Invalid storage path traversal attempt');
    }
    return resolved;
  }
}
