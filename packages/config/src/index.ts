import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env if present (local development)
dotenv.config();

const lowerEnum = <T extends [string, ...string[]]>(values: T, fallback: T[number]) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() ? val.trim().toLowerCase() : undefined),
    z.enum(values).default(fallback)
  );

const safeUrl = (fallback: string) =>
  z.preprocess((val) => {
    if (typeof val !== 'string' || !val.trim()) return undefined;
    const trimmed = val.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }, z.string().url().catch(fallback).default(fallback));

const envSchema = z.object({
  NODE_ENV: lowerEnum(['development', 'test', 'production'], 'development'),
  PORT: z.coerce.number().catch(4000).default(4000),
  APPLICATION_URL: safeUrl('http://localhost:5173'),
  API_URL: safeUrl('http://localhost:4000'),

  // Database
  DATABASE_URL: z.string().min(1).catch('postgresql://postgres:postgres@localhost:5432/vetvision_ai?schema=public').default('postgresql://postgres:postgres@localhost:5432/vetvision_ai?schema=public'),
  DATABASE_URL_UNPOOLED: z.string().optional(),

  // Session & Security
  SESSION_SECRET: z.string().min(16).catch('dev-insecure-secret-replace-in-production-32-chars').default('dev-insecure-secret-replace-in-production-32-chars'),
  COOKIE_DOMAIN: z.string().default('localhost'),
  COOKIE_SECURE: z.coerce.boolean().catch(false).default(false),

  // Storage
  STORAGE_PROVIDER: lowerEnum(['local', 'database', 's3'], 'local'),
  STORAGE_LOCAL_DIR: z.string().default('./data/storage'),
  OBJECT_STORAGE_ENDPOINT: z.string().optional().default('http://localhost:9000'),
  OBJECT_STORAGE_REGION: z.string().optional().default('us-east-1'),
  OBJECT_STORAGE_BUCKET: z.string().optional().default('vetvision-assets'),
  OBJECT_STORAGE_ACCESS_KEY: z.string().optional().default(''),
  OBJECT_STORAGE_SECRET_KEY: z.string().optional().default(''),
  OBJECT_STORAGE_FORCE_PATH_STYLE: z.coerce.boolean().catch(true).default(true),

  // Internal AI Service
  AI_SERVICE_URL: safeUrl('http://localhost:8000'),
  AI_SERVICE_INTERNAL_SECRET: z.string().default('dev-internal-ai-secret-key-32-bytes-long'),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().catch(15000).default(15000),
  AI_MODEL_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).catch(0.65).default(0.65),

  // Email & OTP Provider
  EMAIL_PROVIDER: lowerEnum(['console', 'smtp', 'sendgrid'], 'console'),
  OTP_PROVIDER: lowerEnum(['auto', 'brevo', 'smtp', 'msg91'], 'auto'),
  EMAIL_FROM_ADDRESS: z.string().email().catch('noreply@vetvision.ai').default('noreply@vetvision.ai'),
  EMAIL_FROM_NAME: z.string().default('VetVision AI'),
  SMTP_HOST: z.string().optional().default('localhost'),
  SMTP_PORT: z.coerce.number().optional().catch(587).default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_SECURE: z.coerce.boolean().catch(false).default(false),

  // MSG91 Email OTP Service Configuration (Server-Side Only)
  MSG91_AUTH_KEY: z.string().optional().default(''),
  MSG91_TEMPLATE_ID: z.string().optional().default(''),
  MSG91_EMAIL_TEMPLATE_ID: z.string().optional().default(''),
  MSG91_OTP_API_URL: safeUrl('https://control.msg91.com/api/v5/otp'),
  OTP_EXPIRY_MINUTES: z.coerce.number().catch(10).default(10),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().catch(60).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().catch(5).default(5),

  // Rate Limiting & CORS
  RATE_LIMIT_WINDOW_MS: z.coerce.number().catch(15 * 60 * 1000).default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().catch(1000).default(1000),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:3000')
});

export type EnvConfig = z.infer<typeof envSchema>;

// Strip empty-string environment variables so Zod defaults apply cleanly
const sanitizedEnv: Record<string, string | undefined> = {};
for (const [k, v] of Object.entries(process.env)) {
  sanitizedEnv[k] = typeof v === 'string' && v.trim() === '' ? undefined : v;
}

const result = envSchema.safeParse(sanitizedEnv);
let parsedEnv: EnvConfig;
if (result.success) {
  parsedEnv = result.data;
} else {
  console.warn('Warning: some environment variables failed validation, falling back to safe defaults:', JSON.stringify(result.error.format()));
  parsedEnv = envSchema.parse({});
}

export const config = {
  ...parsedEnv,
  isProduction: parsedEnv.NODE_ENV === 'production',
  isDevelopment: parsedEnv.NODE_ENV === 'development',
  isTest: parsedEnv.NODE_ENV === 'test',
  corsOrigins: parsedEnv.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
};
