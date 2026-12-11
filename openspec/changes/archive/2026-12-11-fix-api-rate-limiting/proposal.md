## Why

`apps/api` currently registers four named throttlers (`default`, `strictAuth`, `passwordReset`, `tokenRefresh`) in `ThrottlerModule.forRoot([...])` alongside a global `ThrottlerGuard`. In `@nestjs/throttler` v6, every throttler in the module array runs simultaneously (`AND` semantics) on every route unless explicitly skipped via `@SkipThrottle({ <name>: true })`, which caps all API endpoints—including `GET /templates`, `GET /sheets`, `PATCH /sheets/:id`, `POST /auth/refresh`, and `POST /auth/login`—at `passwordReset`'s 3 requests per hour. Compounding this defect, the current setup lacks an explicit `errorMessage: 'Throttled'` override, relies solely on raw `req.ip` (colliding for players sharing a Wi-Fi network at a tabletop RPG session and failing behind reverse proxies without `trust proxy`), leaves `POST /auth/password-reset/confirm` unthrottled and `GET /` throttled, offers no `test`/`development` environment control, and lets React Query retry `429` responses on Web and Mobile.

## What Changes

- Replace the four global named throttlers in `apps/api/src/app.module.ts` with a single `default` throttler (`120` requests / `60s`, configurable via `THROTTLE_TTL_MS` and `THROTTLE_LIMIT`) and explicit per-route `@Throttle({ default: ... })` overrides backed by centralized `THROTTLE_POLICIES`, including `10/min` on `POST /auth/login` and `5/min` on `POST /auth/password-reset/confirm`, plus `@SkipThrottle()` on `GET /`.
- Enforce the exact HTTP 429 JSON error payload `{ statusCode: 429, message: "Throttled" }` via `ThrottlerModule` `errorMessage: 'Throttled'`.
- Introduce `AppThrottlerGuard` to track authenticated requests by cryptographically verified JWT access token `user:<userId>` with proxy-aware `ip:<clientIp>` fallback (`req.ips[0]`, `req.ip`, or `req.socket.remoteAddress`).
- Add Joi-validated `TRUST_PROXY` environment configuration and apply `app.set('trust proxy', ...)` in `apps/api/src/main.ts`.
- Add Joi-validated `THROTTLE_ENABLED`, `THROTTLE_TTL_MS`, and `THROTTLE_LIMIT` environment variables where `NODE_ENV=test` disables global throttling by default unless `THROTTLE_ENABLED=true`, `development` permits opt-out via `THROTTLE_ENABLED=false`, and `production` rejects `THROTTLE_ENABLED=false`.
- Add shared non-retryable `4xx`/`429` query retry helpers (`DEFAULT_QUERY_RETRY_COUNT`, `isRetryableApiError`, `shouldRetryApiRequest`) in `@master-sheet/api-client` and configure `QueryClient` in `apps/web` and `apps/mobile` to use `shouldRetryApiRequest`.
- Add unit tests and database-free Supertest HTTP integration tests covering throttler isolation, `userId`/IP buckets, `trust proxy`, `@SkipThrottle()` on `GET /`, and test-mode defaults, and sync `docs/api/contracts.md`, `apps/api/.env.example`, and `apps/api/README.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-rate-limiting`: Require a single `default` throttler with per-route overrides, `@SkipThrottle()` on `GET /`, verified `user:<userId>` and proxy-aware `ip:<clientIp>` tracking, environment-aware throttling controls (`TRUST_PROXY`, `THROTTLE_ENABLED`, `THROTTLE_TTL_MS`, `THROTTLE_LIMIT`), and client non-retry on `4xx`/`429` responses.

## Impact

- `apps/api`: `app.module.ts`, `main.ts`, `app.controller.ts`, `auth/auth.module.ts`, `auth/auth.controller.ts`, new `common/throttler/` guard, policies, and test suites, plus `.env.example` and `README.md`.
- `packages/api-client`: `src/errors.ts`, `src/index.ts`, and `test/http.test.ts`.
- `apps/web` & `apps/mobile`: `QueryClient` default `queries.retry` configuration in `apps/web/src/App.tsx` and `apps/mobile/app/_layout.tsx`.
- `docs/` & `openspec/`: `docs/api/contracts.md`, `openspec/specs/api-rate-limiting/spec.md`, and `openspec/specs/authentication/spec.md` (removing stale `strictAuth` reference).

## Workspace Impact

- `packages/api-client`: Owns the shared platform-neutral HTTP retry policy (`DEFAULT_QUERY_RETRY_COUNT`, `isRetryableApiError`, `shouldRetryApiRequest`) consumed by both `apps/web` and `apps/mobile` so `4xx`/`429` retry suppression is never duplicated across applications.
- `apps/api`: Owns `AppThrottlerGuard`, `THROTTLE_POLICIES`, Joi environment validation (`TRUST_PROXY`, `THROTTLE_ENABLED`, `THROTTLE_TTL_MS`, `THROTTLE_LIMIT`), Express `trust proxy` bootstrap, controller `@Throttle`/`@SkipThrottle` decorators, and rate-limiting unit and HTTP integration tests.
- `apps/web` & `apps/mobile`: Own only their app-local `QueryClient` instantiation wiring `shouldRetryApiRequest` from `@master-sheet/api-client`.
- `docs/` & `openspec/`: Own the API contract table updates (`docs/api/contracts.md`), environment documentation (`apps/api/.env.example`, `apps/api/README.md`), and persistent capability spec (`openspec/specs/api-rate-limiting/spec.md`).
- No new schemas, field metadata, sheet-engine rules, visual tokens, or shared UI primitives are introduced (`packages/contracts`, `packages/sheet-engine`, `packages/design-tokens`, and `packages/ui` remain untouched).
