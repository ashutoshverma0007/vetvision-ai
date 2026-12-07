// ==============================================================================
// VetVision AI Brevo SMTP Email OTP Provider Implementation
// ==============================================================================
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { config } from '@vetvision/config';
import {
  EmailOtpProvider,
  SendEmailOtpParams,
  SendEmailOtpResult,
  VerifyEmailOtpParams,
  VerifyEmailOtpResult,
  ResendEmailOtpParams
} from './email-otp-provider.interface.js';
import { AppError, BadRequestError } from '../../errors.js';
import { logger } from '../../logger.js';

const PLACEHOLDER_VALUES = new Set([
  '',
  'localhost',
  'example_smtp_user',
  'example_smtp_password',
  'your_brevo_smtp_login',
  'your_brevo_smtp_key'
]);

export class BrevoSmtpEmailOtpProvider implements EmailOtpProvider {
  public readonly name = 'BREVO_SMTP';

  private get host(): string {
    return (process.env.SMTP_HOST || config.SMTP_HOST || '').trim();
  }

  private get port(): number {
    const envPort = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined;
    return envPort || config.SMTP_PORT || 587;
  }

  private get user(): string {
    return (process.env.SMTP_USER || config.SMTP_USER || '').trim();
  }

  private get pass(): string {
    return (process.env.SMTP_PASS || config.SMTP_PASS || '').trim();
  }

  private get secure(): boolean {
    if (process.env.SMTP_SECURE !== undefined) {
      return process.env.SMTP_SECURE === 'true';
    }
    return config.SMTP_SECURE;
  }

  private get fromAddress(): string {
    return (process.env.EMAIL_FROM_ADDRESS || config.EMAIL_FROM_ADDRESS || 'noreply@vetvision.ai').trim();
  }

  private get fromName(): string {
    return (process.env.EMAIL_FROM_NAME || config.EMAIL_FROM_NAME || 'VetVision AI').trim();
  }

  public isConfigured(): boolean {
    return (
      !PLACEHOLDER_VALUES.has(this.host) &&
      !PLACEHOLDER_VALUES.has(this.user) &&
      !PLACEHOLDER_VALUES.has(this.pass)
    );
  }

  private ensureConfigured(): void {
    if (!this.isConfigured()) {
      logger.error('Brevo SMTP Email OTP is not configured in server environment');
      throw new AppError(
        'Email OTP service is not configured. Please set SMTP_HOST, SMTP_USER, and SMTP_PASS in .env.',
        500,
        'CONFIGURATION_REQUIRED'
      );
    }
  }

  /**
   * Generates a keyed HMAC-SHA256 digest of email + OTP using SESSION_SECRET
   * so plaintext OTP codes are never persisted in the database.
   */
  public hashOtp(email: string, otp: string): string {
    const secret = process.env.SESSION_SECRET || config.SESSION_SECRET;
    return crypto
      .createHmac('sha256', secret)
      .update(`${email.trim().toLowerCase()}:${otp.trim()}`)
      .digest('hex');
  }

  private generateNumericOtp(length: number = 6): string {
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length);
    return crypto.randomInt(min, max).toString();
  }

  public async sendOtp(params: SendEmailOtpParams): Promise<SendEmailOtpResult> {
    this.ensureConfigured();

    const normalizedEmail = params.email.trim().toLowerCase();
    const expiryMinutes = params.otpExpiryMinutes || config.OTP_EXPIRY_MINUTES || 10;
    const otpLength = params.otpLength || 6;

    const otp = this.generateNumericOtp(otpLength);
    const otpHash = this.hashOtp(normalizedEmail, otp);

    const transporter = nodemailer.createTransport({
      host: this.host,
      port: this.port,
      secure: this.secure,
      auth: {
        user: this.user,
        pass: this.pass
      }
    });

    const subject = 'Your VetVision AI Verification Code';
    const text = [
      'Welcome to VetVision AI.',
      '',
      `Your email verification code is: ${otp}`,
      '',
      `This code expires in ${expiryMinutes} minutes. Do not share it with anyone.`,
      '',
      'If you did not request this registration, you can safely ignore this email.'
    ].join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <div style="display: flex; align-items: center; margin-bottom: 16px;">
          <strong style="font-size: 18px; color: #059669;">VetVision AI</strong>
        </div>
        <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">Verify your email address</h2>
        <p style="margin: 0 0 20px; font-size: 14px; color: #475569; line-height: 1.5;">
          Use the following verification code to complete your VetVision AI registration:
        </p>
        <div style="text-align: center; padding: 18px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; margin-bottom: 20px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #065f46;">${otp}</span>
        </div>
        <p style="margin: 0 0 8px; font-size: 12px; color: #64748b;">
          This code expires in <strong>${expiryMinutes} minutes</strong>. Never share this code with anyone.
        </p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">
          If you did not request this account, you can safely ignore this email.
        </p>
      </div>
    `;

    logger.info('Sending Email OTP via Brevo SMTP', {
      email: normalizedEmail,
      host: this.host,
      port: this.port
    });

    try {
      const info = await transporter.sendMail({
        from: `"${this.fromName}" <${this.fromAddress}>`,
        to: normalizedEmail,
        subject,
        text,
        html
      });

      logger.info('Brevo SMTP Email OTP sent', {
        email: normalizedEmail,
        messageId: info.messageId
      });

      return {
        success: true,
        providerMessage: 'Verification code sent via Brevo SMTP',
        requestId: info.messageId,
        otpHash
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown SMTP error';
      logger.error('Brevo SMTP Email OTP delivery failed', { error: message, email: normalizedEmail });
      throw new AppError(`Email OTP delivery failed: ${message}`, 502, 'PROVIDER_ERROR');
    }
  }

  public async verifyOtp(params: VerifyEmailOtpParams): Promise<VerifyEmailOtpResult> {
    const cleanOtp = params.otp.trim();
    if (!cleanOtp) {
      throw new BadRequestError('Verification code is required');
    }

    if (!params.otpHash) {
      return {
        success: false,
        message: 'Verification state missing or expired. Please request a new code.'
      };
    }

    const expectedHash = this.hashOtp(params.email, cleanOtp);
    const actualBuf = Buffer.from(params.otpHash, 'hex');
    const expectedBuf = Buffer.from(expectedHash, 'hex');

    if (actualBuf.length !== expectedBuf.length) {
      return {
        success: false,
        message: 'Invalid verification code'
      };
    }

    const matched = crypto.timingSafeEqual(actualBuf, expectedBuf);
    if (!matched) {
      return {
        success: false,
        message: 'Invalid verification code'
      };
    }

    return {
      success: true,
      message: 'OTP verified successfully'
    };
  }

  public async resendOtp(params: ResendEmailOtpParams): Promise<SendEmailOtpResult> {
    return this.sendOtp({ email: params.email });
  }
}

export const brevoSmtpEmailOtpProvider = new BrevoSmtpEmailOtpProvider();
