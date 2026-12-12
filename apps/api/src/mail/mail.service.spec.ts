import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

describe('MailService', () => {
  function createService(env: Record<string, unknown> = {}) {
    const config = {
      get: jest.fn((key: string) => env[key]),
    } as unknown as ConfigService;
    return new MailService(config);
  }

  it('sets a default From header from SMTP_FROM, SMTP_USER, or fallback and builds default verification URLs without swapping redirect base', async () => {
    const service = createService({
      APP_URL: 'https://api.mastersheet.test',
      EMAIL_VERIFY_REDIRECT_BASE: 'https://app.mastersheet.test',
      SMTP_FROM: 'no-reply@mastersheet.test',
    });
    const sendMailSpy = jest.fn().mockResolvedValue({ messageId: 'ok' });
    (
      service as unknown as { transporter: { sendMail: jest.Mock } }
    ).transporter = {
      sendMail: sendMailSpy,
    };

    await service.sendVerificationEmail('hero@example.com', 'tok+1/2');

    expect(sendMailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'no-reply@mastersheet.test',
        to: 'hero@example.com',
        html: expect.stringContaining(
          'https://api.mastersheet.test/auth/verify-email?token=tok%2B1%2F2',
        ),
      }),
    );
  });

  it('supports explicit EMAIL_VERIFY_URL template placeholders and defaults password reset links to frontend route', async () => {
    const service = createService({
      FRONTEND_URL: 'https://app.mastersheet.test/',
      EMAIL_VERIFY_URL:
        'https://app.mastersheet.test/verify-email?token={{token}}',
      SMTP_USER: 'mailer@mastersheet.test',
    });
    const sendMailSpy = jest.fn().mockResolvedValue({ messageId: 'ok' });
    (
      service as unknown as { transporter: { sendMail: jest.Mock } }
    ).transporter = {
      sendMail: sendMailSpy,
    };

    await service.sendVerificationEmail('hero@example.com', 'v-token');
    expect(sendMailSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: 'mailer@mastersheet.test',
        html: expect.stringContaining(
          'https://app.mastersheet.test/verify-email?token=v-token',
        ),
      }),
    );

    await service.sendPasswordResetEmail('hero@example.com', 'r token');
    expect(sendMailSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: 'mailer@mastersheet.test',
        html: expect.stringContaining(
          'https://app.mastersheet.test/reset-password?token=r%20token',
        ),
      }),
    );
  });
});
