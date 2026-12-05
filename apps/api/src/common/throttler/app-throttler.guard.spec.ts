import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { AppThrottlerGuard } from './app-throttler.guard';

class TestableAppThrottlerGuard extends AppThrottlerGuard {
  public exposeGetTracker(req: Record<string, unknown>): Promise<string> {
    return this.getTracker(req);
  }
}

describe('AppThrottlerGuard.getTracker', () => {
  const jwtSecret = 'unit-test-secret';
  let jwtService: JwtService;
  let guard: TestableAppThrottlerGuard;

  beforeEach(() => {
    jwtService = new JwtService({ secret: jwtSecret });
    const storageMock: ThrottlerStorage = {
      increment: jest.fn(),
    };
    const configService = new ConfigService({ JWT_SECRET: jwtSecret });

    guard = new TestableAppThrottlerGuard(
      [{ name: 'default', ttl: 60_000, limit: 120 }],
      storageMock,
      new Reflector(),
      jwtService,
      configService,
    );
  });

  it('tracks by user:<userId> when req.user is already populated', async () => {
    const tracker = await guard.exposeGetTracker({
      user: { userId: 'user-123' },
      ip: '10.0.0.1',
    });

    expect(tracker).toBe('user:user-123');
  });

  it('tracks by user:<sub> when a valid signed access JWT is supplied', async () => {
    const token = await jwtService.signAsync({
      sub: 'user-jwt-1',
      email: 'hero@example.com',
      typ: 'access',
      jti: 'jti-1',
    });

    const tracker = await guard.exposeGetTracker({
      headers: { authorization: `Bearer ${token}` },
      ip: '10.0.0.1',
    });

    expect(tracker).toBe('user:user-jwt-1');
  });

  it('falls back to IP when Authorization is missing or Bearer token is forged, expired, malformed, or non-access', async () => {
    const forgedToken = await new JwtService({
      secret: 'wrong-secret',
    }).signAsync({
      sub: 'spoofed-user',
      email: 'spoof@example.com',
      typ: 'access',
      jti: 'jti-spoof',
    });

    const expiredToken = await jwtService.signAsync(
      {
        sub: 'user-expired',
        email: 'expired@example.com',
        typ: 'access',
        jti: 'jti-expired',
      },
      { expiresIn: -10 },
    );

    const refreshToken = await jwtService.signAsync({
      sub: 'user-refresh-only',
      email: 'hero@example.com',
      typ: 'refresh',
      jti: 'jti-refresh',
    });

    await expect(
      guard.exposeGetTracker({
        headers: {},
        ip: '198.51.100.9',
      }),
    ).resolves.toBe('ip:198.51.100.9');

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: `Bearer ${forgedToken}` },
        ip: '198.51.100.10',
      }),
    ).resolves.toBe('ip:198.51.100.10');

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: `Bearer ${expiredToken}` },
        ip: '198.51.100.11',
      }),
    ).resolves.toBe('ip:198.51.100.11');

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: 'Bearer not-a-valid-jwt' },
        ip: '198.51.100.12',
      }),
    ).resolves.toBe('ip:198.51.100.12');

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: `Bearer ${refreshToken}` },
        ip: '198.51.100.13',
      }),
    ).resolves.toBe('ip:198.51.100.13');
  });

  it('prefers req.ips[0] over req.ip, then socket.remoteAddress, then unknown', async () => {
    await expect(
      guard.exposeGetTracker({
        ips: ['203.0.113.5', '10.0.0.2'],
        ip: '10.0.0.2',
      }),
    ).resolves.toBe('ip:203.0.113.5');

    await expect(
      guard.exposeGetTracker({
        ips: [],
        ip: '192.0.2.44',
      }),
    ).resolves.toBe('ip:192.0.2.44');

    await expect(
      guard.exposeGetTracker({
        socket: { remoteAddress: '127.0.0.1' },
      }),
    ).resolves.toBe('ip:127.0.0.1');

    await expect(guard.exposeGetTracker({})).resolves.toBe('ip:unknown');
  });
});
