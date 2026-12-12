import { isIP } from 'node:net';
import type { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';

const EXPRESS_TRUST_PROXY_PRESETS = new Set([
  'loopback',
  'linklocal',
  'uniquelocal',
]);

/**
 * Validates Express `trust proxy` string expressions (presets, IPs, or CIDRs).
 */
export function isValidTrustProxyString(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return false;
  }

  const entries = trimmed.split(',').map((entry) => entry.trim());
  for (const entry of entries) {
    if (entry.length === 0) {
      return false;
    }

    if (EXPRESS_TRUST_PROXY_PRESETS.has(entry)) {
      continue;
    }

    const parts = entry.split('/');
    if (parts.length > 2) {
      return false;
    }

    const [ip, prefix] = parts;
    const ipVersion = isIP(ip ?? '');
    if (ipVersion === 0) {
      return false;
    }

    if (prefix !== undefined) {
      if (!/^\d+$/.test(prefix)) {
        return false;
      }
      const maxPrefix = ipVersion === 4 ? 32 : 128;
      if (Number(prefix) > maxPrefix) {
        return false;
      }
    }
  }

  return true;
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
