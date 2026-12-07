import { StorageProvider } from './storage.interface.js';
import { LocalStorageAdapter } from './local.storage.js';
import { DatabaseStorageAdapter } from './database.storage.js';
import { S3StorageAdapter } from './s3.storage.js';
import { config } from '@vetvision/config';

const isServerlessRuntime = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
);

let storageInstance: StorageProvider;

if (config.STORAGE_PROVIDER === 's3') {
  storageInstance = new S3StorageAdapter();
} else if (
  config.STORAGE_PROVIDER === 'database' ||
  (isServerlessRuntime && config.STORAGE_PROVIDER === 'local')
) {
  storageInstance = new DatabaseStorageAdapter();
} else {
  storageInstance = new LocalStorageAdapter();
}

export const storage = storageInstance;
export * from './storage.interface.js';
