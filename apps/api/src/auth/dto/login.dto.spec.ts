import { createAppValidationPipe } from '../../common/validation-pipe';
import { LoginDto } from './login.dto';

describe('LoginDto validation', () => {
  const pipe = createAppValidationPipe();
  const metadata = {
    type: 'body' as const,
    metatype: LoginDto,
    data: '',
  };

  it('accepts a non-empty password that does not meet registration complexity so failed logins reach lockout tracking', async () => {
    const result = (await pipe.transform(
      {
        email: 'hero@example.com',
        password: 'weak',
      },
      metadata,
    )) as LoginDto;

    expect(result).toBeInstanceOf(LoginDto);
    expect(result.email).toBe('hero@example.com');
    expect(result.password).toBe('weak');
  });

  it('rejects an empty password and invalid emails', async () => {
    await expect(
      pipe.transform({ email: 'hero@example.com', password: '' }, metadata),
    ).rejects.toThrow();
    await expect(
      pipe.transform({ email: 'not-an-email', password: 'weak' }, metadata),
    ).rejects.toThrow();
  });
});
