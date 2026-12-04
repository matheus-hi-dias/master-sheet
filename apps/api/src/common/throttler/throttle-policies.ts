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
