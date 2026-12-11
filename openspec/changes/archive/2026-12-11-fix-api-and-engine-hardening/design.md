## Context

Phase 0 audit (`docs/roadmap.md` § `0.4`) identified shared schema/engine bugs and backend security/correctness issues spanning `@master-sheet/contracts`, `@master-sheet/sheet-engine`, and `apps/api`.

## Goals / Non-Goals

**Goals:**

- Enforce valid domain bounds at schema parse time (`dots`, `select`, `repeater`) and keep `defaultFieldValue` inside those bounds so default sheet payloads pass `validateSheetData`.
- Restrict formula evaluation, rollable attribute discovery, and default generation to top-level section fields while recursively stripping computed formula keys inside repeater rows as well as top-level objects.
- Enforce exact/ranged function arity in `Parser.parseFunctionCall`.
- Fix `LoginDto` lockout bypass, atomic refresh rotation & password reset consumption/revocation, safe cookie decoding, full `clearCookie` attributes, `MailService` links/`from`, single `ConfigModule` Joi validation, single `PrismaModule` pool with `OnModuleDestroy`, `@IsNotEmpty()` on `CreateTemplateDto.name`, UUID validation before DB queries on `/sheets/:id`, and in-transaction validated delta + orphan tag cleanup.

**Non-Goals:**

- Database schema migrations (all changes fit existing Prisma models).
- Introducing new endpoints or changing dice-rolling capabilities beyond fixing `collectRollableAttributes` repeater leakage.

## Decisions

### 1. Schema Bounds & Top-Level Collection in `@master-sheet/contracts`

- `MAX_DOTS = 100` bounds `dotsFieldSchema.maxDots` (`.int().min(1).max(MAX_DOTS)`) and `defaultValue` (`.int().min(0).max(MAX_DOTS).optional()`).
- `selectFieldSchema.options` requires `.min(1).max(1000)` and `repeaterFieldSchema.itemSchema` requires `.min(1).max(50)`.
- `collectTopLevelFields(structure)` lives in `@master-sheet/contracts` so `defaults.ts`, `@master-sheet/sheet-engine/formula.ts`, `@master-sheet/sheet-engine/validation.ts`, and `structure-editor.ts` share a single implementation without workspace duplication.

### 2. Repeater-Safe `stripFormulaKeys` & Arity-Checked Formula Parser

- `Parser.parseFunctionCall` checks `args.length` against `{ min, max }` (`floor`/`ceil`/`round`/`abs` -> `1..1`; `min`/`max` -> `2..64`), throwing `FormulaParseError('FORMULA_SYNTAX', ...)`.
- `stripFormulaKeys` recursively cleans top-level objects and each object element within `repeater` arrays using that repeater's `itemSchema`, ensuring repeater-only formula keys cannot overwrite or strip unrelated top-level fields.
- `computeStructureFormulas` and `collectRollableAttributes` iterate `collectTopLevelFields(structure)` so child repeater formulas/numbers do not leak into top-level maps or dice attributes.

### 3. Atomic Transactions & DI Hygiene in `apps/api`

- `LoginDto` declares `@IsEmail()` and `@IsString() @IsNotEmpty()` independently from `RegisterDto` so failed passwords always hit `AuthService.login()` lockout tracking.
- `AuthService.refresh` executes lookup + conditional `updateMany({ where: { id, revoked: false } })` + replacement `issueSession(tx, ...)` inside `prisma.$transaction`; if `claimed.count !== 1` or `record.revoked`, it revokes all active user refresh tokens inside the transaction before throwing `UnauthorizedException`.
- `AuthService.confirmPasswordReset` computes the bcrypt hash beforehand, then atomically consumes the reset token (`updateMany({ where: { tokenHash, used: false } })`), updates the user password/lockout counters, and revokes all active `RefreshToken` rows inside one `$transaction`.
- `PrismaModule` is imported into `AuthModule` so one shared `PrismaService` instance serves the application using `ConfigService.getOrThrow('DATABASE_URL')` and disconnects via `OnModuleDestroy`.
- `MailService` builds clickable verification links from `EMAIL_VERIFY_URL` (defaulting to `${APP_URL}/auth/verify-email?token={{token}}`) and password reset links from `PASSWORD_RESET_URL` or `${FRONTEND_URL}/reset-password?token=...`, always setting `from`.
- `SheetOwnerGuard` checks `isUUID(sheetId)` via `class-validator` (`BadRequestException`) before hitting Prisma, while `SheetsController` also declares `ParseUUIDPipe` on `findOne`, `update`, and `remove`. `SheetsService.update` writes the validated delta returned by `validateData` and calls `sweepOrphanTags(tx)` inside the update transaction.

## Risks / Trade-offs

- [Risk] Existing unit test fixtures in `sheet-owner.guard.spec.ts` or downstream workspaces may use non-UUID IDs (`'sheet-1'`) or empty `options: []` / `itemSchema: []`. -> Mitigation: Update affected test fixtures to valid UUID v4 / valid schema fields alongside running all workspace test suites before committing.
