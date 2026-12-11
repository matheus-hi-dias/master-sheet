## Why

Phase 0 audit (`docs/roadmap.md` § `0.4`) surfaced correctness and security hardening gaps across `@master-sheet/contracts`, `@master-sheet/sheet-engine`, and `apps/api`: repeater child fields leaking into top-level formula computations/rollable attributes/stripping, unvalidated formula function arity, out-of-range default values and loose `dots`/`select`/`repeater` schemas, `LoginDto` blocking account lockout counters via password policy checks, non-atomic refresh token rotation and password reset token consumption, unguarded `decodeURIComponent` cookie parsing, raw `process.env` reads in services, incomplete `clearCookie` attributes, swapped email verification / non-renderable password-reset links without `SMTP_FROM`, pre-bootstrap `assertAuthConfig()` breaking Joi defaults, duplicate `PrismaService` provider pool in `AuthModule`, blank template names accepted by `CreateTemplateDto`, missing UUID param validation before `SheetOwnerGuard` DB lookups, and post-transaction orphan tag sweeping / uncaptured validated data in `SheetsService.update`. Resolving these establishes a secure, consistent foundation before Phase 1 templates and sync work.

## What Changes

- **Contracts (`packages/contracts`):** Export `MAX_DOTS` (`100`) and `collectTopLevelFields`; tighten `dotsFieldSchema` (integer `maxDots` 1..100, optional integer `defaultValue` 0..100), `selectFieldSchema` (`options.min(1)`), and `repeaterFieldSchema` (`itemSchema.min(1)`); clamp `defaultFieldValue` bounds for `number` (`min`/`max`) and `dots` (`[0, maxDots]`), return `undefined` when `select.options` is empty, and scope `structureDefaultValues` to top-level fields.
- **Sheet Engine (`packages/sheet-engine`):** Enforce arity bounds for `floor`, `ceil`, `round`, `abs` (`1`) and `min`, `max` (`2..64`) in `Parser.parseFunctionCall`; consume `collectTopLevelFields` across `formula.ts`, `validation.ts`, and `structure-editor.ts` so `computeStructureFormulas` and `collectRollableAttributes` ignore repeater sub-fields while `stripFormulaKeys` strips both top-level and nested repeater-row formula keys; reject non-integer `dots` values in `validateSheetData`.
- **Auth & Mail & Startup (`apps/api`):** Decouple `LoginDto` from `RegisterDto` password regex so failed login attempts count toward lockout; wrap `AuthService.refresh` and `confirmPasswordReset` in atomic Prisma `$transaction` blocks (conditional `updateMany` with `revoked: false` / `used: false` + revoking active sessions on password reset); guard `parseCookie` against malformed URI encoding; replace `process.env.NODE_ENV` with `ConfigService`; align `clearCookie` options with `buildCookie`; add email/URL keys to `APP_ENV_VALIDATION_SCHEMA` and fix `MailService` `from`, `EMAIL_VERIFY_URL`, and `PASSWORD_RESET_URL` / frontend reset link construction; remove pre-bootstrap `assertAuthConfig()`; import `PrismaModule` into `AuthModule`; inject `ConfigService` and implement `OnModuleDestroy` in `PrismaService`.
- **Templates & Sheets (`apps/api`):** Enforce trimmed non-empty `CreateTemplateDto.name`; validate UUIDs in `SheetOwnerGuard` before hitting Prisma and apply `ParseUUIDPipe` to `GET/PATCH /sheets/:id`; persist the validated delta and sweep orphan tags inside the `SheetsService.update` `$transaction`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `template-schema-engine`: Tighten `dots`/`select`/`repeater` bounds, bound defaults in `@master-sheet/contracts`, validate formula function arity, isolate repeater child formulas/attributes, recursively strip repeater formula keys, and reject fractional dot counts in `validateSheetData`.
- `authentication`: Decouple `LoginDto` from registration password policy, enforce atomic refresh token rotation and password reset revocation, harden cookie parsing/clearing and `ConfigService`/`PrismaModule` wiring, remove pre-bootstrap `assertAuthConfig`, and fix `MailService` sender and verification/reset links.
- `sheet-management`: Enforce UUID param validation prior to sheet lookups on `GET`/`PATCH`/`DELETE /sheets/:id`, and persist validated delta + sweep orphan tags inside the `SheetsService.update` transaction.
- `template-management`: Require trimmed non-empty template `name` on creation (`CreateTemplateDto`).

## Impact

- `packages/contracts`: `src/template.ts`, `src/defaults.ts`, `test/contracts.test.ts`.
- `packages/sheet-engine`: `src/formula.ts`, `src/validation.ts`, `src/structure-editor.ts`, `test/formula.test.ts`, `test/validation.test.ts`.
- `apps/api`: `src/main.ts`, `src/common/env-validation.ts`, `src/prisma/prisma.service.ts`, `src/prisma/prisma.service.spec.ts`, `src/auth/auth.module.ts`, `src/auth/dto/login.dto.ts`, `src/auth/dto/login.dto.spec.ts` (new), `src/auth/auth.service.ts`, `src/auth/auth.service.spec.ts`, `src/auth/auth.controller.ts`, `src/auth/auth.controller.spec.ts`, `src/mail/mail.service.ts`, `src/mail/mail.service.spec.ts` (new), `src/templates/dto/create-template.dto.ts`, `src/sheets/guards/sheet-owner.guard.ts`, `src/sheets/guards/sheet-owner.guard.spec.ts`, `src/sheets/sheets.controller.ts`, `src/sheets/sheets.controller.spec.ts`, `src/sheets/sheets.service.ts`, `src/sheets/sheets.service.spec.ts`.
- `docs`: `docs/api/contracts.md`, `docs/roadmap.md`.

## Workspace Impact

- `packages/contracts`: Owns canonical schema constraints (`MAX_DOTS`, non-empty `options`/`itemSchema`), `collectTopLevelFields`, and bounded default value helpers consumed by both frontend apps and backend validation.
- `packages/sheet-engine`: Owns formula arity validation, top-level-scoped formula/rollable evaluation, recursive formula-key stripping for repeaters, and integer dot validation.
- `apps/api`: Owns authentication/cookie/session transaction boundaries, `MailService` URL/sender construction, `ConfigService`/`PrismaModule` DI wiring, DTO validation, and `SheetsModule` transaction/UUID guard boundaries.
- `apps/web` and `apps/mobile` are not modified unless an existing fixture needs compliance with the canonical non-empty `options`/`itemSchema` schema.
