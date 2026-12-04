import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { APP_ENV_VALIDATION_SCHEMA } from '../env-validation';
import { AppThrottlerGuard } from './app-throttler.guard';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  resolveThrottleEnabled,
  resolveTrustProxySetting,
} from './throttle-policies';

class TestableAppThrottlerGuard extends AppThrottlerGuard {
  public exposeGetTracker(req: Record<string, unknown>): Promise<string> {
    return this.getTracker(req);
  }
}

describe('throttle-policies helpers', () => {
  describe('resolveThrottleEnabled', () => {
    it('disables throttling by default in test mode and allows explicit opt-in', () => {
      expect(resolveThrottleEnabled('test', undefined)).toBe(false);
      expect(resolveThrottleEnabled('test', true)).toBe(true);
    });

    it('enables throttling by default in development and allows explicit opt-out', () => {
      expect(resolveThrottleEnabled('development', undefined)).toBe(true);
      expect(resolveThrottleEnabled('development', false)).toBe(false);
    });

    it('always enforces throttling in production regardless of override', () => {
      expect(resolveThrottleEnabled('production', undefined)).toBe(true);
      expect(resolveThrottleEnabled('production', false)).toBe(true);
    });
  });

  describe('resolveTrustProxySetting', () => {
    it('returns false for unset or falsy values and preserves truthy proxy configs', () => {
      expect(resolveTrustProxySetting(undefined)).toBe(false);
      expect(resolveTrustProxySetting(false)).toBe(false);
      expect(resolveTrustProxySetting(0)).toBe(false);
      expect(resolveTrustProxySetting('')).toBe(false);
      expect(resolveTrustProxySetting(true)).toBe(true);
      expect(resolveTrustProxySetting(1)).toBe(1);
      expect(resolveTrustProxySetting('loopback')).toBe('loopback');
    });
  });

  describe('APP_ENV_VALIDATION_SCHEMA rate-limit & proxy rules', () => {
    const baseEnv = {
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      JWT_SECRET: 'unit-test-secret',
    };

    it('rejects THROTTLE_ENABLED=false in production', () => {
      const result = APP_ENV_VALIDATION_SCHEMA.validate({
        ...baseEnv,
        NODE_ENV: 'production',
        THROTTLE_ENABLED: 'false',
      });
      expect(result.error).toBeDefined();
    });

    it('defaults THROTTLE_ENABLED to true in production and validates throttle/proxy defaults', () => {
      const result = APP_ENV_VALIDATION_SCHEMA.validate({
        ...baseEnv,
        NODE_ENV: 'production',
      });
      expect(result.error).toBeUndefined();
      expect(result.value).toMatchObject({
        NODE_ENV: 'production',
        THROTTLE_ENABLED: true,
        TRUST_PROXY: false,
        THROTTLE_TTL_MS: DEFAULT_THROTTLE_TTL_MS,
        THROTTLE_LIMIT: DEFAULT_THROTTLE_LIMIT,
      });
    });

    it('accepts valid TRUST_PROXY values and rejects negative hops or non-positive throttle settings', () => {
      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({ ...baseEnv, TRUST_PROXY: 'true' })
          .value,
      ).toMatchObject({ TRUST_PROXY: true });
      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({ ...baseEnv, TRUST_PROXY: 1 })
          .value,
      ).toMatchObject({ TRUST_PROXY: 1 });
      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({
          ...baseEnv,
          TRUST_PROXY: 'loopback',
        }).value,
      ).toMatchObject({ TRUST_PROXY: 'loopback' });

      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({ ...baseEnv, TRUST_PROXY: -1 })
          .error,
      ).toBeDefined();
      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({ ...baseEnv, THROTTLE_TTL_MS: 0 })
          .error,
      ).toBeDefined();
      expect(
        APP_ENV_VALIDATION_SCHEMA.validate({ ...baseEnv, THROTTLE_LIMIT: -5 })
          .error,
      ).toBeDefined();
    });
  });
});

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

  it('falls back to IP when Bearer token is forged, expired, or non-access', async () => {
    const forgedToken = await new JwtService({
      secret: 'wrong-secret',
    }).signAsync({
      sub: 'spoofed-user',
      email: 'spoof@example.com',
      typ: 'access',
      jti: 'jti-spoof',
    });

    const refreshToken = await jwtService.signAsync({
      sub: 'user-refresh-only',
      email: 'hero@example.com',
      typ: 'refresh',
      jti: 'jti-refresh',
    });

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: `Bearer ${forgedToken}` },
        ip: '198.51.100.10',
      }),
    ).resolves.toBe('ip:198.51.100.10');

    await expect(
      guard.exposeGetTracker({
        headers: { authorization: `Bearer ${refreshToken}` },
        ip: '198.51.100.11',
      }),
    ).resolves.toBe('ip:198.51.100.11');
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
