import type { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';

export interface ThrottleRule {
  readonly limit: number;
  readonly ttl: number;
}

export type DefaultThrottlePolicy = Record<'default', ThrottleRule>;

export const DEFAULT_THROTTLE_TTL_MS = 60_000;
export const DEFAULT_THROTTLE_LIMIT = 120;

export const THROTTLE_POLICIES = {
  register: { default: { limit: 3, ttl: 60_000 } },
  login: { default: { limit: 10, ttl: 60_000 } },
  tokenRefresh: { default: { limit: 60, ttl: 60_000 } },
  logout: { default: { limit: 30, ttl: 60_000 } },
  verifyEmail: { default: { limit: 5, ttl: 60_000 } },
  resendVerification: { default: { limit: 3, ttl: 60_000 } },
  passwordResetRequest: { default: { limit: 3, ttl: 3_600_000 } },
  passwordResetConfirm: { default: { limit: 5, ttl: 60_000 } },
} satisfies Record<string, DefaultThrottlePolicy>;

/**
 * Resolves whether global throttling is active for the current runtime.
 * Production always enforces throttling regardless of env overrides.
 */
export function resolveThrottleEnabled(
  nodeEnv: string,
  configuredEnabled?: boolean,
): boolean {
  if (nodeEnv === 'production') {
    return true;
  }

  return configuredEnabled ?? nodeEnv !== 'test';
}

/**
 * Normalizes the Express `trust proxy` setting from validated config values.
 */
export function resolveTrustProxySetting(
  raw: boolean | number | string | undefined,
): boolean | number | string {
  if (raw === undefined || raw === false || raw === 0 || raw === '') {
    return false;
  }

  return raw;
}

/**
 * Builds the global ThrottlerModule configuration from validated app config.
 */
export function createThrottlerModuleOptions(
  config: ConfigService,
): ThrottlerModuleOptions {
  const nodeEnv = config.get<string>('NODE_ENV') ?? 'development';
  const enabled = resolveThrottleEnabled(
    nodeEnv,
    config.get<boolean>('THROTTLE_ENABLED'),
  );

  return {
    errorMessage: 'Throttled',
    skipIf: () => !enabled,
    throttlers: [
      {
        name: 'default',
        ttl: config.get<number>('THROTTLE_TTL_MS') ?? DEFAULT_THROTTLE_TTL_MS,
        limit: config.get<number>('THROTTLE_LIMIT') ?? DEFAULT_THROTTLE_LIMIT,
      },
    ],
  };
}

/**
 * Applies the validated `TRUST_PROXY` setting to the Express adapter.
 */
export function configureTrustProxy(
  app: NestExpressApplication,
  configService: ConfigService,
): void {
  const trustProxy = resolveTrustProxySetting(
    configService.get<boolean | number | string>('TRUST_PROXY'),
  );
  app.set('trust proxy', trustProxy);
}
