import { BadRequestException } from '@nestjs/common';
import { apiErrorEnvelopeSchema } from '@master-sheet/contracts';
import { createAppValidationPipe } from '../../common/validation-pipe';
import { RegisterDto } from './register.dto';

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
});
