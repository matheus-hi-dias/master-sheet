import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

interface SendMailOptions {
  to?: string;
  from?: string;
  subject?: string;
  text?: string;
  html?: string;
}

interface MailTransporter {
  sendMail(
    options: SendMailOptions,
  ): Promise<{ accepted?: string[]; messageId?: string }>;
}

@Injectable()
export class MailService {
  private transporter: MailTransporter | null = null;
  private readonly logger = new Logger(MailService.name);

  constructor(private config: ConfigService) {
    const service = this.config.get<string>('SMTP_SERVICE');
    const host = this.config.get<string>('SMTP_HOST');
    const port = this.config.get<number>('SMTP_PORT');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASSWORD');

    if (service && user && pass) {
      this.transporter = nodemailer.createTransport({
        service,
        auth: {
          user,
          pass,
        },
      });
      this.logger.log(`Configured mail transporter for service ${service}`);
    } else if (host && port && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: !!this.config.get<boolean>('SMTP_SECURE'),
        auth: {
          user,
          pass,
        },
      });
      this.logger.log(`Configured SMTP mail transporter for ${host}:${port}`);
    } else {
      this.logger.warn(
        'SMTP not configured; falling back to logging transport',
      );
      this.transporter = null;
    }
  }

  async sendMail(options: SendMailOptions) {
    const from =
      options.from ??
      this.config.get<string>('SMTP_FROM') ??
      this.config.get<string>('SMTP_USER') ??
      'noreply@mastersheet.com';
    const mailOptions: SendMailOptions = { ...options, from };

    if (this.transporter) {
      try {
        const result = await this.transporter.sendMail(mailOptions);
        this.logger.log(`Email sent to ${mailOptions.to}`);
        return result;
      } catch (e) {
        this.logger.error('Error sending email', e as Error);
        throw e;
      }
    }

    // Fallback: log the message body for development
    this.logger.log('--- Email (logged fallback) ---');
    this.logger.log(`From: ${from}`);
    this.logger.log(`To: ${mailOptions.to}`);
    this.logger.log(`Subject: ${mailOptions.subject}`);
    if (mailOptions.text) this.logger.log(mailOptions.text);
    if (mailOptions.html) this.logger.log(mailOptions.html);
    this.logger.log('--- End Email ---');
    return { accepted: [String(mailOptions.to)], messageId: 'logged-fallback' };
  }

  private buildTokenUrl(
    configuredUrl: string | undefined,
    defaultBaseUrl: string,
    defaultPath: string,
    token: string,
  ): string {
    const encodedToken = encodeURIComponent(token);
    const trimmed = configuredUrl?.trim();
    if (trimmed) {
      if (trimmed.includes('{{token}}') || trimmed.includes('{token}')) {
        return trimmed
          .replace(/\{\{token\}\}/g, encodedToken)
          .replace(/\{token\}/g, encodedToken);
      }
      const separator = trimmed.includes('?') ? '&' : '?';
      return `${trimmed}${separator}token=${encodedToken}`;
    }

    const base = defaultBaseUrl.replace(/\/$/, '');
    return `${base}${defaultPath}?token=${encodedToken}`;
  }

  async sendVerificationEmail(to: string, token: string) {
    const verifyUrl = this.buildTokenUrl(
      this.config.get<string>('EMAIL_VERIFY_URL'),
      this.config.get<string>('APP_URL') ?? 'http://localhost:3000',
      '/auth/verify-email',
      token,
    );

    return this.sendMail({
      to,
      subject: 'Verify your email',
      text: `Verify your email on Master Sheet by visiting: ${verifyUrl}`,
      html: `<p>Verify your email by clicking <a href="${verifyUrl}">here</a></p>`,
    });
  }

  async sendPasswordResetEmail(to: string, token: string) {
    const resetBaseUrl =
      this.config.get<string>('FRONTEND_URL') ??
      this.config.get<string>('EMAIL_VERIFY_REDIRECT_BASE') ??
      'http://localhost:5173';
    const resetUrl = this.buildTokenUrl(
      this.config.get<string>('PASSWORD_RESET_URL'),
      resetBaseUrl,
      '/reset-password',
      token,
    );

    return this.sendMail({
      to,
      subject: 'Reset your password',
      text: `Reset your password by visiting: ${resetUrl}`,
      html: `<p>Reset your password by clicking <a href="${resetUrl}">here</a></p>`,
    });
  }
}
