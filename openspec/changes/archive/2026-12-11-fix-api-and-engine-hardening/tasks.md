## Tasks

- [x] 1. Tighten `dots`/`select`/`repeater` schemas (`MAX_DOTS`), add `collectTopLevelFields`, and bound `defaultFieldValue` / `structureDefaultValues` in `packages/contracts`, with unit tests in `packages/contracts/test/contracts.test.ts`.
- [x] 2. Enforce formula function arity, isolate `computeStructureFormulas`/`collectRollableAttributes` to top-level fields, recursively strip repeater formula keys in `stripFormulaKeys`, reject non-integer dots in `validateSheetData`, and add tests in `packages/sheet-engine`.
- [x] 3. Harden `LoginDto`, atomic `AuthService.refresh` / `confirmPasswordReset` transactions, safe `parseCookie`, `ConfigService`-backed `NODE_ENV` & cookie `clearCookie` attributes, and update auth controller/service tests.
- [x] 4. Fix `MailService` `from` default and `EMAIL_VERIFY_URL` / `PASSWORD_RESET_URL` links + `APP_ENV_VALIDATION_SCHEMA` keys, remove pre-bootstrap `assertAuthConfig()` from `main.ts`, wire `AuthModule` -> `PrismaModule`, and update `PrismaService` (`ConfigService` + `OnModuleDestroy`) with unit tests.
- [x] 5. Add trimmed `@IsNotEmpty()` on `CreateTemplateDto.name`, enforce UUID validation in `SheetOwnerGuard` + `ParseUUIDPipe` on `GET`/`PATCH /sheets/:id`, and persist validated delta + run `sweepOrphanTags(tx)` inside `SheetsService.update` `$transaction` with tests.
- [x] 6. Update `docs/api/contracts.md` if needed and run full verification gate (`contracts` build/test, `sheet-engine` build/test, `api` check-types/lint/test, `web`/`mobile` check-types/test, `format:check`, `verify:invariants`, `openspec validate --strict`).
