import { APP_ENV_VALIDATION_SCHEMA } from './env-validation';
import {
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL_MS,
  resolveThrottleEnabled,
} from './throttler/throttle-policies';
import {
  isValidTrustProxyString,
  resolveTrustProxySetting,
} from './trust-proxy';

describe('env-validation & trust-proxy helpers', () => {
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

  describe('resolveTrustProxySetting & isValidTrustProxyString', () => {
    it('returns false for unset or falsy values and preserves truthy proxy configs', () => {
      expect(resolveTrustProxySetting(undefined)).toBe(false);
      expect(resolveTrustProxySetting(false)).toBe(false);
      expect(resolveTrustProxySetting(0)).toBe(false);
      expect(resolveTrustProxySetting('')).toBe(false);
      expect(resolveTrustProxySetting(true)).toBe(true);
      expect(resolveTrustProxySetting(1)).toBe(1);
      expect(resolveTrustProxySetting('loopback')).toBe('loopback');
    });

    it('accepts Express presets, valid IPv4/IPv6 addresses, CIDRs, and comma-separated lists', () => {
      for (const value of [
        'loopback',
        'linklocal',
        'uniquelocal',
        '127.0.0.1',
        '10.0.0.0/8',
        'loopback, 10.0.0.0/8',
        'fc00::/7',
      ]) {
        expect(isValidTrustProxyString(value)).toBe(true);
      }
    });

    it('rejects empty strings, invalid names, bad CIDRs, and negative hop strings', () => {
      for (const value of [
        '',
        '   ',
        '-1',
        '1.5',
        'invalid',
        '10.0.0.0/33',
        'fc00::/129',
        '10.0.0.0/abc',
        'loopback,',
        '10.0.0.1/8/1',
      ]) {
        expect(isValidTrustProxyString(value)).toBe(false);
      }
    });
  });

  describe('APP_ENV_VALIDATION_SCHEMA', () => {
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

    it('accepts valid TRUST_PROXY strings, numbers, and booleans', () => {
      for (const [input, expected] of [
        ['true', true],
        ['false', false],
        ['0', 0],
        ['1', 1],
        [1, 1],
        ['loopback', 'loopback'],
        ['linklocal', 'linklocal'],
        ['uniquelocal', 'uniquelocal'],
        ['127.0.0.1', '127.0.0.1'],
        ['10.0.0.0/8', '10.0.0.0/8'],
        ['loopback, 10.0.0.0/8', 'loopback, 10.0.0.0/8'],
        ['fc00::/7', 'fc00::/7'],
      ] as const) {
        const result = APP_ENV_VALIDATION_SCHEMA.validate({
          ...baseEnv,
          TRUST_PROXY: input,
        });
        expect(result.error).toBeUndefined();
        expect(result.value).toMatchObject({ TRUST_PROXY: expected });
      }
    });

    it('rejects invalid TRUST_PROXY values including negative/malformed env strings', () => {
      for (const invalid of [
        '-1',
        -1,
        '1.5',
        'invalid',
        '10.0.0.0/33',
        'loopback,',
        '',
      ]) {
        const result = APP_ENV_VALIDATION_SCHEMA.validate({
          ...baseEnv,
          TRUST_PROXY: invalid,
        });
        expect(result.error).toBeDefined();
      }
    });

    it('rejects non-positive THROTTLE_TTL_MS and THROTTLE_LIMIT', () => {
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
