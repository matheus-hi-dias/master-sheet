# API Contracts

Reconciled REST endpoint reference, cross-checked against `apps/api` source. DTOs live in `apps/api/src/*/dto/`. All mutation routes validate via the global `ValidationPipe` (`whitelist: true`).

## Conventions

- **Platform selection:** clients send the `x-client-platform` header (`web` default, `mobile`) so auth responses choose cookie vs. secure-store handling.
- **Refresh cookie (web):** `master-sheet-refresh-token`, set as HttpOnly, Secure, SameSite.
- **Rate limiting** (see `openspec/specs/api-rate-limiting/spec.md`): single `default` throttler (120/min by default, configurable via `THROTTLE_LIMIT` and `THROTTLE_TTL_MS`) with explicit per-route `@Throttle({ default: ... })` overrides so sensitive limits never leak onto general endpoints. `AppThrottlerGuard` tracks verified access-JWT `user:<userId>` keys with proxy-aware `ip:<clientIp>` fallback (`TRUST_PROXY`), skips `NODE_ENV=test` unless `THROTTLE_ENABLED=true`, and exempts `GET /`.
- **Errors:** standard NestJS HTTP exceptions; throttled requests return `429` with `{ statusCode: 429, message: "Throttled" }`.
- **Shared wire contracts:** request/response shapes live in `@master-sheet/contracts` (`packages/contracts/src/envelopes.ts`), with template/sheet schemas in `template.ts`/`sheet.ts`. The API validates `Template.structure` through `validateTemplateStructure` from `@master-sheet/sheet-engine`; web and mobile consume the same schemas, issue codes, and envelope types instead of redeclaring them.
- **Validation errors:** both the global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) and structured template/sheet validation return HTTP `400` with `{ statusCode: 400, message: string[], error: "Bad Request", issues: [{ code, path, message }] }` (or `{ message, issues }` for domain guard checks). Every `issues[].code` belongs to `API_ERROR_CODES` in `@master-sheet/contracts`: `ISSUE_CODES` (structural/sheet/generic, including `UNKNOWN_PROPERTY` for unexpected properties and `INVALID_VALUE` for constraints without a dedicated code) and `PASSWORD_RULE_CODES` (`MIN_LENGTH`, `LOWERCASE`, `UPPERCASE`, `DIGIT`, `SPECIAL_CHAR`).

## Auth Module

| Method | Route                          | Description                                                                                                                                                 | DTO / Protection                   | Throttle          |
| :----- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------- | :---------------- |
| `POST` | `/auth/register`               | Create user; bcrypt-hashed password; no `password` in response.                                                                                             | `RegisterDto` / Public             | 3/min             |
| `POST` | `/auth/login`                  | Verify credentials (`LoginDto` checks non-empty password without enforcing registration complexity so bad passwords hit lockout); set refresh cookie (web). | `LoginDto` / Public                | 10/min            |
| `POST` | `/auth/refresh`                | Atomically rotate refresh token inside `$transaction`; return fresh access token.                                                                           | `RefreshTokenDto` / Public         | 60/min            |
| `POST` | `/auth/logout`                 | Revoke session and clear refresh cookie with matching `path`/`httpOnly`/`sameSite`/`secure` attributes.                                                     | `RefreshTokenDto` / Public         | 30/min            |
| `POST` | `/auth/verify-email`           | Programmatic email verification.                                                                                                                            | `VerifyEmailDto` / Public          | 5/min             |
| `GET`  | `/auth/verify-email`           | One-click verify; redirects to `<base>/email-verified?status=success\|expired\|invalid`.                                                                    | `token` query / Public             | 5/min             |
| `POST` | `/auth/resend-verification`    | Re-issue verification link (`EMAIL_VERIFY_URL` or `${APP_URL}/auth/verify-email?token=...`) with explicit `from` (generic anti-enumeration response).       | `ResendVerificationDto` / Public   | 3/min             |
| `POST` | `/auth/password-reset/request` | Issue a one-time password reset token and email frontend link (`PASSWORD_RESET_URL` or `${FRONTEND_URL}/reset-password?token=...`).                         | `RequestPasswordResetDto` / Public | 3/hr              |
| `POST` | `/auth/password-reset/confirm` | Atomically apply new password, clear lockout, mark token used, and revoke active refresh tokens inside `$transaction`.                                      | `ConfirmPasswordResetDto` / Public | 5/min             |
| `GET`  | `/auth/me`                     | Current user payload (`ActiveUser`).                                                                                                                        | `JwtAuthGuard`                     | 120/min (default) |

## Templates Module

Everything under `/templates` applies `JwtAuthGuard` at the controller level; ownership is enforced per-route.

| Method   | Route                 | Description                                                                                                                                                                                                  | DTO / Protection                                              |
| :------- | :-------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| `POST`   | `/templates`          | Create a template skeleton (JSON) with trimmed non-empty `name` (`CreateTemplateDto`) and tags.                                                                                                              | `CreateTemplateDto` / `JwtAuthGuard` + `TemplatePayloadGuard` |
| `GET`    | `/templates`          | List templates (own + public by default). Query: `tags` (comma-separated), `tagMode` (`and` \| `or`, default `or`), `isPublic`, `search`, `system`, `scope` (`public` \| `mine`), `page`, `limit` (max 100). | `JwtAuthGuard`                                                |
| `GET`    | `/templates/:id`      | Return full structure for dynamic rendering (public or owner). Cached by the guard, no second query.                                                                                                         | `TemplateAccessGuard`                                         |
| `POST`   | `/templates/:id/fork` | Clone a public/owned template into a private one; returns `201` and sets `forkedFromId`.                                                                                                                     | `TemplateAccessGuard`                                         |
| `PATCH`  | `/templates/:id`      | Update template (owner only); bumps `version` and syncs `structure.version`.                                                                                                                                 | `UpdateTemplateDto` / `OwnerGuard` + `TemplatePayloadGuard`   |
| `DELETE` | `/templates/:id`      | Delete template; returns `204`, or `409` when sheets depend on it (owner only).                                                                                                                              | `OwnerGuard`                                                  |

### Structure Id Convention

Field `id`s are the canonical reference for formula `expression` identifiers and `dependencies`, and are the keys persisted in `Sheet.data`. Builders generate human-readable, label-derived (slugified, deduplicated) ids for new fields and keep formula references in sync when a still-auto id changes; externally supplied ids are preserved. The API validates the DSL server-side: duplicate ids, formula grammar, whitelisted functions with strict arity (`floor`/`ceil`/`round`/`abs` = 1; `min`/`max` = 2..64), identifiers used in `expression` must be declared in `dependencies`, dependencies must resolve to existing numeric fields (`number`, `dots`, `checkbox`), formula depth is limited to 1 (cycles impossible), and repeater nesting is capped at 6 levels. Field and container bounds are enforced (`name` 1–120 trimmed, `description` ≤ 2000, `tags` ≤ 20 × 32 chars, `tabs` ≤ 20, `sections` ≤ 40, `fields` ≤ 100, `dots.maxDots` integer 1–100, non-empty `select.options` 1–1000, non-empty `repeater.itemSchema` 1–50).

## Sheets Module

Everything under `/sheets` applies `JwtAuthGuard` at the controller level; ownership is enforced per-route via `SheetOwnerGuard`. Read/mutation responses return `SheetDetail` with read-time formula values in `computed: Record<string, number | null>` without persisting them in `Sheet.data`.

| Method   | Route         | Description                                                                                                                                                                                | DTO / Protection                      |
| :------- | :------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------ |
| `POST`   | `/sheets`     | Instantiate a `Sheet` from an accessible `templateId` (public or owned); validates `data` via `validateSheetData`; optional `tags`.                                                        | `CreateSheetDto` / `JwtAuthGuard`     |
| `GET`    | `/sheets`     | List current user's sheets (`PaginatedResult<SheetSummary>`). Query: `search`, `templateId`, `tags`, `tagMode` (`and` \| `or`), `page`, `limit` (max 100).                                 | `ListSheetsQueryDto` / `JwtAuthGuard` |
| `GET`    | `/sheets/:id` | Retrieve a single sheet (`ParseUUIDPipe` + `SheetOwnerGuard` UUID check) with `template.structure`, private `tags`, and read-time `computed` values (owner only).                          | `SheetOwnerGuard`                     |
| `PATCH`  | `/sheets/:id` | Update `character`, private `tags`, and/or merge validated partial `data` via PostgreSQL JSONB merge (`\|\|`) with in-transaction orphan tag sweep after `validateSheetData` (owner only). | `UpdateSheetDto` / `SheetOwnerGuard`  |
| `DELETE` | `/sheets/:id` | Delete an owned sheet (`ParseUUIDPipe` + `SheetOwnerGuard` UUID check) and sweep orphaned tags inside `$transaction`; returns `204` (owner only).                                          | `SheetOwnerGuard`                     |

## Tags Module

Everything under `/tags` applies `JwtAuthGuard` at the controller level and enforces dual-scope isolation (`template` vs `sheet`). Tag names are normalized via `.toLowerCase().trim()`.

| Method | Route   | Description                                                                                                                | DTO / Protection                    |
| :----- | :------ | :------------------------------------------------------------------------------------------------------------------------- | :---------------------------------- |
| `GET`  | `/tags` | List tags for autocomplete. Query: `scope` (`template` \| `sheet`, required), `search` (optional substring, max 32 chars). | `ListTagsQueryDto` / `JwtAuthGuard` |

## Root

| Method | Route | Description                         | Protection                  |
| :----- | :---- | :---------------------------------- | :-------------------------- |
| `GET`  | `/`   | Greeting/health probe (plain text). | Public (rate-limit skipped) |

---

Keep this document in sync whenever API contracts change (`Job: always update on endpoint/DTO/guard/throttle modifications`).
