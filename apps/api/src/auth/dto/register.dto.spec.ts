import { BadRequestException } from '@nestjs/common';
import { apiErrorEnvelopeSchema } from '@master-sheet/contracts';
import { createAppValidationPipe } from '../../common/validation-pipe';
import { ConfirmPasswordResetDto } from './confirm-password-reset.dto';
import { RegisterDto } from './register.dto';
import { ResendVerificationDto } from './resend-verification.dto';

describe('RegisterDto password policy', () => {
  const pipe = createAppValidationPipe();
  const metadata = {
    type: 'body' as const,
    metatype: RegisterDto,
    data: '',
  };

  it('accepts a password that satisfies the shared policy', async () => {
    const result = (await pipe.transform(
      {
        email: 'hero@example.com',
        password: 'Password123!',
        name: 'Hero',
      },
      metadata,
    )) as RegisterDto;

    expect(result).toBeInstanceOf(RegisterDto);
    expect(result.password).toBe('Password123!');
  });

  it.each([
    { password: 'Ab1!', expectedCode: 'MIN_LENGTH' },
    { password: 'ABCDEF1!', expectedCode: 'LOWERCASE' },
    { password: 'abcdef1!', expectedCode: 'UPPERCASE' },
    { password: 'Abcdefg!', expectedCode: 'DIGIT' },
    { password: 'Abcdefg1', expectedCode: 'SPECIAL_CHAR' },
  ])(
    'rejects "$password" with rule code $expectedCode alongside the message',
    async ({ password, expectedCode }) => {
      let caught: unknown;

      try {
        await pipe.transform(
          {
            email: 'hero@example.com',
            password,
            name: 'Hero',
          },
          metadata,
        );
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(BadRequestException);
      const response = (caught as BadRequestException).getResponse();
      const parsed = apiErrorEnvelopeSchema.parse(response);

      expect(parsed.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: expectedCode,
            path: ['password'],
            message: expect.stringContaining('Password must be at least 8'),
          }),
        ]),
      );
    },
  );

  it('maps unrecognized constraints (e.g. invalid email) to INVALID_VALUE', async () => {
    let caught: unknown;

    try {
      await pipe.transform(
        {
          email: 'not-an-email',
          password: 'Password123!',
          name: 'Hero',
        },
        metadata,
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BadRequestException);
    const response = (caught as BadRequestException).getResponse();
    const parsed = apiErrorEnvelopeSchema.parse(response);

    expect(parsed.issues).toEqual([
      expect.objectContaining({
        code: 'INVALID_VALUE',
        path: ['email'],
        message: expect.any(String),
      }),
    ]);
  });

  it('maps non-whitelisted properties to UNKNOWN_PROPERTY', async () => {
    let caught: unknown;

    try {
      await pipe.transform(
        {
          email: 'hero@example.com',
          password: 'Password123!',
          name: 'Hero',
          extraField: 'unexpected',
        },
        metadata,
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BadRequestException);
    const response = (caught as BadRequestException).getResponse();
    const parsed = apiErrorEnvelopeSchema.parse(response);

    expect(parsed.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'UNKNOWN_PROPERTY',
          path: ['extraField'],
          message: expect.any(String),
        }),
      ]),
    );
  });

  it('accepts passwords containing newlines when all character classes are present', async () => {
    const result = (await pipe.transform(
      {
        email: 'hero@example.com',
        password: 'Aa1!\n5678',
        name: 'Hero',
      },
      metadata,
    )) as RegisterDto;

    expect(result.password).toBe('Aa1!\n5678');
  });

  it('enforces the shared password policy on ConfirmPasswordResetDto', async () => {
    const resetMetadata = {
      type: 'body' as const,
      metatype: ConfirmPasswordResetDto,
      data: '',
    };

    const accepted = (await pipe.transform(
      {
        token: 'a'.repeat(16),
        password: 'Password123!',
      },
      resetMetadata,
    )) as ConfirmPasswordResetDto;
    expect(accepted.password).toBe('Password123!');

    let caught: unknown;
    try {
      await pipe.transform(
        {
          token: 'a'.repeat(16),
          password: 'onlylowercase',
        },
        resetMetadata,
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BadRequestException);
    const parsed = apiErrorEnvelopeSchema.parse(
      (caught as BadRequestException).getResponse(),
    );
    expect(parsed.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'UPPERCASE', path: ['password'] }),
        expect.objectContaining({ code: 'DIGIT', path: ['password'] }),
        expect.objectContaining({ code: 'SPECIAL_CHAR', path: ['password'] }),
      ]),
    );
  });

  it('validates email via PickType on ResendVerificationDto', async () => {
    const resendMetadata = {
      type: 'body' as const,
      metatype: ResendVerificationDto,
      data: '',
    };

    const accepted = (await pipe.transform(
      { email: 'hero@example.com' },
      resendMetadata,
    )) as ResendVerificationDto;
    expect(accepted).toBeInstanceOf(ResendVerificationDto);
    expect(accepted.email).toBe('hero@example.com');

    await expect(
      pipe.transform({ email: 'not-an-email' }, resendMetadata),
    ).rejects.toThrow(BadRequestException);
  });
});
