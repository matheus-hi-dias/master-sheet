import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { JwtPayload } from '../../auth/types/auth.types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function extractBearerToken(req: Record<string, unknown>): string | undefined {
  if (!isRecord(req.headers)) {
    return undefined;
  }

  const rawAuth = req.headers.authorization;
  if (typeof rawAuth !== 'string') {
    return undefined;
  }

  const match = /^Bearer\s+(.+)$/i.exec(rawAuth.trim());
  return match?.[1]?.trim() || undefined;
}

function extractClientIp(req: Record<string, unknown>): string {
  if (Array.isArray(req.ips) && req.ips.length > 0) {
    const firstProxiedIp = readNonEmptyString(req.ips[0]);
    if (firstProxiedIp) {
      return firstProxiedIp;
    }
  }

  const directIp = readNonEmptyString(req.ip);
  if (directIp) {
    return directIp;
  }

  if (isRecord(req.socket)) {
    const remoteAddress = readNonEmptyString(req.socket.remoteAddress);
    if (remoteAddress) {
      return remoteAddress;
    }
  }

  return 'unknown';
}

/**
 * Global rate-limit guard that keys authenticated requests by verified user ID
 * and falls back to proxy-aware client IP for public or unauthenticated calls.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    if (isRecord(req.user)) {
      const userId = readNonEmptyString(req.user.userId);
      if (userId) {
        return `user:${userId}`;
      }
    }

    const token = extractBearerToken(req);
    const secret = this.configService.get<string>('JWT_SECRET');
    if (token && secret) {
      try {
        const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
          secret,
        });
        const sub = readNonEmptyString(payload.sub);
        if (payload.typ === 'access' && sub) {
          return `user:${sub}`;
        }
      } catch {
        // Invalid or expired tokens fall back to IP tracking; JwtAuthGuard handles 401.
      }
    }

    return `ip:${extractClientIp(req)}`;
  }
}
