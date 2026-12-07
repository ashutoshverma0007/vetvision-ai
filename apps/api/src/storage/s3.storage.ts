import { Readable } from 'stream';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { StorageProvider, SaveFileInput, SaveFileResult } from './storage.interface.js';
import { validateAndPrepareFile } from './storage.utils.js';
import { AppError, NotFoundError } from '../errors.js';
import { config } from '@vetvision/config';

/**
 * Production S3-compatible adapter (AWS S3, Cloudflare R2, MinIO, Supabase Storage).
 */
export class S3StorageAdapter implements StorageProvider {
  private client: S3Client;
  private bucket: string;

  constructor() {
    this.bucket = config.OBJECT_STORAGE_BUCKET || 'vetvision-assets';

    if (!config.OBJECT_STORAGE_ACCESS_KEY || !config.OBJECT_STORAGE_SECRET_KEY) {
      if (config.isProduction) {
        throw new AppError('S3 Storage credentials missing in production environment', 500, 'STORAGE_CONFIG_ERROR');
      }
    }

    this.client = new S3Client({
      region: config.OBJECT_STORAGE_REGION || 'us-east-1',
      endpoint: config.OBJECT_STORAGE_ENDPOINT || undefined,
      forcePathStyle: config.OBJECT_STORAGE_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: config.OBJECT_STORAGE_ACCESS_KEY || '',
        secretAccessKey: config.OBJECT_STORAGE_SECRET_KEY || ''
      }
    });
  }

  private ensureConfigured(): void {
    if (!config.OBJECT_STORAGE_ACCESS_KEY || !config.OBJECT_STORAGE_SECRET_KEY) {
      throw new AppError('S3StorageAdapter requires OBJECT_STORAGE_ACCESS_KEY and OBJECT_STORAGE_SECRET_KEY', 500);
    }
  }

  public async saveFile(input: SaveFileInput): Promise<SaveFileResult> {
    this.ensureConfigured();
    const { checksum, storageKey } = validateAndPrepareFile(input.buffer, input.mimeType);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: input.buffer,
        ContentType: input.mimeType,
        Metadata: { sha256: checksum }
      })
    );

    return {
      storageKey,
      sizeBytes: input.buffer.length,
      checksum,
      mimeType: input.mimeType
    };
  }

  public async getFileStream(storageKey: string): Promise<Readable> {
    this.ensureConfigured();
    try {
      const response = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: storageKey })
      );
      if (!response.Body) {
        throw new NotFoundError('Requested S3 storage asset body is empty');
      }
      return response.Body as Readable;
    } catch (err: any) {
      if (err instanceof NotFoundError) throw err;
      throw new NotFoundError(`Unable to retrieve S3 storage asset: ${storageKey}`);
    }
  }

  public async getFileBuffer(storageKey: string): Promise<Buffer> {
    const stream = await this.getFileStream(storageKey);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  public async deleteFile(storageKey: string): Promise<void> {
    this.ensureConfigured();
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey })
    );
  }
}
