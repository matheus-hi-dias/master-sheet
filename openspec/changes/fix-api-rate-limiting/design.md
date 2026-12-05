## Context

Following the consolidation onto `@nestjs/throttler` v6 (`2026-07-28-consolidate-api-rate-limiting`), `apps/api/src/app.module.ts` configures four throttlers (`default`, `strictAuth`, `passwordReset`, `tokenRefresh`) in `ThrottlerModule.forRoot([...])` paired with a global `APP_GUARD` (`ThrottlerGuard`). In `@nestjs/throttler` v6, `ThrottlerGuard.canActivate()` loops over **every** registered throttler for every request unless explicitly skipped with `@SkipThrottle({ <name>: true })`. As a result, `passwordReset` (`3` requests per `3,600,000 ms`) enforces a 3-request/hour cap across the entire API (`GET /templates`, `GET /sheets`, `PATCH /sheets/:id`, `POST /auth/refresh`, `POST /auth/login`), immediately triggering HTTP `429` during normal browsing and testing.

Additional gaps surfaced during investigation:

- `ThrottlerModule` relies on the default `@nestjs/throttler` error string (`"ThrottlerException: Too Many Requests"`) instead of `"Throttled"` required by `openspec/specs/api-rate-limiting/spec.md` and `docs/api/contracts.md`.
- `ThrottlerGuard.getTracker` keys solely on `req.ip`, causing shared-Wi-Fi collisions at tabletop RPG sessions and collapsing all clients onto a single proxy IP when Express `trust proxy` is unconfigured.
- `POST /auth/password-reset/confirm` has no strict throttle override, while the root health check (`GET /`) is unnecessarily rate-limited.
- Automated tests running under `NODE_ENV=test` hit `127.0.0.1` in bursts without a clean opt-in/opt-out mechanism, while `NODE_ENV=production` needs a hard guardrail against accidentally disabling throttling.
- Web and Mobile `QueryClient` instances use TanStack Query's default retry behavior, issuing 3 automatic retries even on `429` or `4xx` responses.

## Goals / Non-Goals

**Goals:**

- Eliminate cross-route limit leakage by registering a single `default` throttler globally and overriding limits per route via `@Throttle({ default: ... })` using centralized `THROTTLE_POLICIES`.
- Standardize the HTTP 429 JSON error contract (`{ statusCode: 429, message: "Throttled" }`).
- Isolate authenticated users (`user:<userId>`) from shared-IP collisions while safely falling back to proxy-aware client IPs (`ip:<clientIp>`) for unauthenticated or invalidly authenticated requests.
- Support reverse-proxy deployments via Joi-validated `TRUST_PROXY` and Express `app.set('trust proxy', ...)`.
- Provide safe environment controls (`THROTTLE_ENABLED`, `THROTTLE_TTL_MS`, `THROTTLE_LIMIT`) that default throttling off in `test`, allow opt-in for rate-limit tests, allow dev opt-out, and reject `THROTTLE_ENABLED=false` in `production`.
- Prevent retry storms on `4xx`/`429` in Web and Mobile through a shared helper in `@master-sheet/api-client`.
- Verify all behaviors with unit tests and database-free Supertest HTTP integration tests.

**Non-Goals:**

- Introducing Redis or distributed rate-limit storage (in-memory storage remains appropriate for the current single-instance architecture).
- Introducing a burst (`short`) second global throttler (keeps decorator ergonomics simple and prevents accidental multi-throttler leakage).
- Changing `Sheet`/`Template` payload contracts, database schema, or UI error toast components.

## Decisions

### 1. Single `default` Throttler with Centralized `THROTTLE_POLICIES`

Register only `{ name: 'default', ttl, limit }` in `ThrottlerModule.forRootAsync()` (`120` requests / `60_000 ms` by default). Auth endpoints in `apps/api/src/auth/auth.controller.ts` override `{ default: { limit, ttl } }` via `THROTTLE_POLICIES` (`apps/api/src/common/throttler/throttle-policies.ts`), including bumping `login` to `10/min` (friendlier to tabletop sessions/typos while still blocking brute-force, alongside existing account lockout), adding `5/min` on `password-reset/confirm`, and applying `@SkipThrottle()` on `GET /`.

_Alternative considered:_ Keeping multiple named throttlers and adding `@SkipThrottle({ strictAuth: true, passwordReset: true, tokenRefresh: true })` to every non-auth controller and route. Rejected because every future controller/endpoint would silently inherit `passwordReset` (3/hour) if a developer forgot `@SkipThrottle`.

### 2. Verified `user:<userId>` Tracking Inside `AppThrottlerGuard`

Because NestJS executes `APP_GUARD` before controller/route `@UseGuards(JwtAuthGuard)`, `req.user` is not yet populated when the global throttler runs. `AppThrottlerGuard` (`apps/api/src/common/throttler/app-throttler.guard.ts`) extends `ThrottlerGuard` and:

1. Checks `req.user.userId` if already present.
2. Otherwise extracts a `Bearer` token from `Authorization` and verifies it cryptographically via `JwtService.verifyAsync(token, { secret })` (with `AuthModule` exporting `JwtModule`). Only when verification succeeds with `payload.typ === 'access'` and a non-empty `sub` does it key on `user:${payload.sub}`.
3. Falls back to `ip:<clientIp>` (`req.ips[0]` -> `req.ip` -> `req.socket.remoteAddress` -> `'unknown'`) whenever the token is absent, expired, malformed, forged, or a refresh token.

_Alternative considered:_ Decoding the JWT payload without signature verification (rejected: trivial tracker spoofing via forged `sub` claims), or converting `JwtAuthGuard` into a global `APP_GUARD` with `@Public()` across all existing routes (larger blast radius outside rate limiting).

### 3. Express `trust proxy` and Joi Environment Validation

`apps/api/src/app.module.ts` validates four new env vars in Joi:

- `TRUST_PROXY`: boolean (`true`/`false`), non-negative integer hop count, or Express trust-proxy string (default `false`), applied via `app.set('trust proxy', resolveTrustProxySetting(...))` in `apps/api/src/main.ts` using `NestExpressApplication`.
- `THROTTLE_ENABLED`: optional boolean in `development`/`test` (resolved via `resolveThrottleEnabled`: defaults to `true` in `development`, `false` in `test`), and strictly restricted to `Joi.valid(true).default(true)` when `NODE_ENV === 'production'`.
- `THROTTLE_TTL_MS` (default `60000`) and `THROTTLE_LIMIT` (default `120`).

`ThrottlerModule.forRootAsync` passes `errorMessage: 'Throttled'` and `skipIf: () => !enabled`.

### 4. Shared Non-Retryable Error Predicate in `@master-sheet/api-client`

`packages/api-client/src/errors.ts` exports `DEFAULT_QUERY_RETRY_COUNT = 2`, `isRetryableApiError`, and `shouldRetryApiRequest`. Caller-aborted requests (`aborted: true`) and non-`408` `4xx` `ApiError` responses (including `429`) return `false`; `5xx`, `408` timeouts, and non-aborted transport network errors (`status: 0` or plain `Error`) retry up to `maxRetries`. Both `apps/web/src/App.tsx` and `apps/mobile/app/_layout.tsx` configure `new QueryClient({ defaultOptions: { queries: { retry: (failureCount, error) => shouldRetryApiRequest(failureCount, error) } } })`.

### 5. Database-Free Supertest Integration Suite

`apps/api/src/common/throttler/throttling.integration.spec.ts` mounts an isolated Nest Express test application with `AppThrottlerGuard`, `ThrottlerModule.forRootAsync`, `JwtModule`, and a lightweight test controller mirroring general, login, password-reset, and skipped health routes. This runs inside `pnpm --filter @master-sheet/api test` without requiring a live PostgreSQL instance, asserting exact HTTP `429` JSON payloads, non-leakage onto general routes, per-`userId` isolation, forged-token fallback, `trust proxy` `X-Forwarded-For` isolation, and `NODE_ENV=test` default bypass.

## Risks / Trade-offs

- [Risk] `AppThrottlerGuard` verifies the access JWT once per authenticated request before `JwtStrategy` runs again in `JwtAuthGuard`. → Mitigation: HMAC-SHA256 verification on short JWT strings takes sub-millisecond CPU and avoids database hits; `JwtAuthGuard` remains solely responsible for HTTP `401` rejections.
- [Risk] Setting `TRUST_PROXY=true` in an environment directly exposed to the public internet without a reverse proxy allows `X-Forwarded-For` header spoofing. → Mitigation: `TRUST_PROXY` defaults to `false` and documentation explicitly instructs setting hop count (`1`) or trusted CIDR/loopback in proxy deployments.
- [Risk] `feat/sheets-module` currently holds ahead commits (including Expo 58 in `apps/mobile`) compared to `develop`. → Mitigation: Implement on `fix/api-rate-limiting` branched from `develop` without running `pnpm install`, fast-forward `develop`, then merge `develop` into `feat/sheets-module` resolving `app.module.ts`, `docs/api/contracts.md`, and `apps/mobile/app/_layout.tsx` cleanly.

## Migration Plan

1. Implement and verify the change on `fix/api-rate-limiting` (branched from `develop`).
2. Merge `fix/api-rate-limiting` into `develop` (fast-forward) and archive/sync specs as appropriate.
3. Merge `develop` into `feat/sheets-module` (preserving `SheetsModule`, `TagsModule`, and Expo 58 layout imports) and re-run full monorepo verification (`api-client`, `api`, `web`, `mobile`, `verify:invariants`).
