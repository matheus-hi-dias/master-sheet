## Why

Three domain rules are re-declared per application even though `@master-sheet/contracts` already owns the concept they belong to:

- **Field metadata.** `NUMERIC_FIELD_TYPES` exists twice (web and mobile, identical). `FIELD_TYPE_LABELS` exists only in mobile, in Portuguese, inside a builder file. `FIELD_TYPES` exists a third time hardcoded in `apps/web/src/features/builder/lib/structureImport.ts`. Meanwhile `packages/contracts/src/template.ts` already exports `SUPPORTED_FIELD_TYPES`, `fieldTypeSchema`, and `isSupportedFieldType`.
- **Password policy.** The same rule is expressed three ways: a single `@Matches` regex in the API with English messages, five separate Zod rules in web with Portuguese messages, and only "required" checks in mobile. A mobile user can type a password the screen accepts and the server rejects with a message in another language.
- **Template summaries.** `totalFields` and `collectTabFieldLabels` are pure domain functions living inside `apps/mobile/services/templates.ts` — a transport file — with no web equivalent.

Each of these is a copy of something that already has an owner, and two of them have already diverged. This is the cheapest slice of the drift map: mostly deletions.

**Depends on:** `p1-fix-agent-context`. **Blocks:** `p3`, `p4`.

## What Changes

- Move `NUMERIC_FIELD_TYPES` into `packages/contracts` and delete both local copies.
- Replace the local label maps with `FIELD_TYPE_CODES` and stable message keys in `contracts`; each application owns a `pt-BR` catalog that maps code to display string. No locale switching, no ICU, no pluralization.
- Define the password policy once in `contracts` as a Zod schema plus `PASSWORD_RULE_CODES` and the canonical pattern; the API `RegisterDto`, the web register form, and the mobile auth screen all consume it.
- Add stable message keys for the subset of `ISSUE_CODES` that reaches a user, with a per-application `pt-BR` catalog.
- Move `totalFields` and `collectTabFieldLabels` from the mobile transport file into `contracts` as domain functions.
- **BREAKING** (internal): import paths change for the moved symbols; no wire contract changes.

## Workspace Impact

| concern introduced                                              | owning workspace     | notes                                   |
| :-------------------------------------------------------------- | :------------------- | :-------------------------------------- |
| field-type metadata (`NUMERIC_FIELD_TYPES`, `FIELD_TYPE_CODES`) | `packages/contracts` | already owns `SUPPORTED_FIELD_TYPES`    |
| password policy (schema, rule codes, pattern)                   | `packages/contracts` | consumed by API, web, mobile            |
| user-facing message keys for issue and rule codes               | `packages/contracts` | codes only; translations stay app-local |
| template summary helpers                                        | `packages/contracts` | pure functions over `TemplateStructure` |
| `pt-BR` catalogs                                                | each application     | app-local by design, not shared         |

No new package. No visual token, primitive, or transport concern in this change.

## Capabilities

### New Capabilities

<!-- None. All changes extend an existing capability. -->

### Modified Capabilities

- `shared-domain-contracts`: adds single-owner requirements for field metadata, the password policy, user-facing message codes, and template summary helpers.

## Impact

- `packages/contracts`: new `metadata.ts`, `password.ts`, `messages.ts`, `summary.ts` modules and their exports.
- `apps/web`: `features/builder/lib/structureOps.ts` and `structureImport.ts` consume shared metadata; `features/auth/schemas/authSchema.ts` consumes the shared password policy; new `lib/i18n/pt-BR.ts`.
- `apps/mobile`: `lib/builder/structureOps.ts` loses its label map; `app/login.tsx` gains the shared password rules; `services/templates.ts` loses the summary helpers; new `lib/i18n/pt-BR.ts`.
- `apps/api`: `auth/dto/register.dto.ts` consumes the shared pattern and codes while keeping `class-validator` at the HTTP boundary.
- Risk: the API must keep rejecting weak passwords identically after the change; a parity test over the shared schema is required before the local rules are deleted.
