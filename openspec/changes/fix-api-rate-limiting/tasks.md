## 1. Shared API Client Retry Policy

- [x] 1.1 Add `DEFAULT_QUERY_RETRY_COUNT`, `isRetryableApiError`, and `shouldRetryApiRequest` in `packages/api-client/src/errors.ts` and re-export them from `packages/api-client/src/index.ts`.
- [x] 1.2 Add unit tests in `packages/api-client/test/http.test.ts` verifying `4xx`/`429` do not retry and `5xx`/network errors retry up to `maxRetries`.
- [x] 1.3 Configure `QueryClient` default `queries.retry` with `shouldRetryApiRequest` in `apps/web/src/App.tsx` and `apps/mobile/app/_layout.tsx`.

## 2. Backend Throttler Policies, Guard & Environment Config

- [x] 2.1 Create `apps/api/src/common/throttler/throttle-policies.ts` with `DEFAULT_THROTTLE_TTL_MS`, `DEFAULT_THROTTLE_LIMIT`, `THROTTLE_POLICIES`, `resolveThrottleEnabled`, and `resolveTrustProxySetting`.
- [x] 2.2 Create `apps/api/src/common/throttler/app-throttler.guard.ts` extending `ThrottlerGuard` to track verified `access` JWT `user:<userId>` keys with proxy-aware `ip:<clientIp>` fallback (`req.ips[0]` -> `req.ip` -> `req.socket.remoteAddress`).
- [x] 2.3 Export `JwtModule` from `apps/api/src/auth/auth.module.ts` so `AppThrottlerGuard` can inject `JwtService`.
- [x] 2.4 Update `apps/api/src/app.module.ts` to validate `TRUST_PROXY`, `THROTTLE_ENABLED` (locked to `true` in `production`), `THROTTLE_TTL_MS`, and `THROTTLE_LIMIT` via Joi, configure `ThrottlerModule.forRootAsync` with a single `default` throttler and `errorMessage: 'Throttled'`, and register `AppThrottlerGuard` as `APP_GUARD`.

## 3. Route Decorators & Proxy Bootstrap

- [x] 3.1 Update `apps/api/src/main.ts` to create a `NestExpressApplication` and apply `app.set('trust proxy', resolveTrustProxySetting(...))`.
- [x] 3.2 Update `apps/api/src/auth/auth.controller.ts` to apply `@Throttle(THROTTLE_POLICIES.<route>)` overrides (`register`, `login` 10/min, `refresh`, `logout`, `verifyEmail`, `resendVerification`, `passwordResetRequest`, and `passwordResetConfirm` 5/min).
- [x] 3.3 Add `@SkipThrottle()` to `getHello()` (`GET /`) in `apps/api/src/app.controller.ts`.

## 4. Automated Unit & HTTP Integration Tests

- [x] 4.1 Create `apps/api/src/common/throttler/app-throttler.guard.spec.ts` covering `resolveThrottleEnabled`, `resolveTrustProxySetting`, and `AppThrottlerGuard.getTracker` (verified `userId`, invalid/forged/non-access token fallback, `req.ips[0]`, `req.ip`, and `'unknown'`).
- [x] 4.2 Create `apps/api/src/common/throttler/throttling.integration.spec.ts` (Supertest, database-free) verifying general routes exceed 3 requests without auth leakage and return `{ statusCode: 429, message: 'Throttled' }` past limit, auth overrides enforce their limits, `GET /` skips throttling, distinct users on the same IP have independent buckets, `trust proxy` isolates `X-Forwarded-For` client IPs, and `NODE_ENV=test` skips throttling by default.

## 5. Documentation & Verification

- [x] 5.1 Sync `docs/api/contracts.md`, `apps/api/.env.example`, and `apps/api/README.md` with the single `default` throttler behavior, updated Auth/Root throttle rules, and `TRUST_PROXY` / `THROTTLE_*` env vars.
- [x] 5.2 Run `@master-sheet/api-client`, `@master-sheet/api`, `@master-sheet/web`, and `pnpm verify:invariants` checks on `fix/api-rate-limiting`, commit, fast-forward `develop`, merge `develop` into `feat/sheets-module`, and re-run full monorepo checks including `@master-sheet/mobile`.
