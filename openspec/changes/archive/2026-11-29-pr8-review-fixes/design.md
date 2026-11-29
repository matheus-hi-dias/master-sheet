## Context

PR #8 shipped `p1`–`p5`. The owner's review and CodeQL found gaps between the specs and the code (see `proposal.md`). This change closes them without introducing new packages. Relevant current state:

- `apps/api/src/common/validation-pipe.ts` emits `issues[].code` as password-rule codes, an explicit `context.code`, or the raw class-validator constraint name (`isEmail`, `whitelistValidation`, …).
- `packages/api-client/src/errors.ts` keeps only codes in `ISSUE_CODES`; everything else vanishes from `codes` and `issues`.
- Web and mobile repeat `formatApiErrorMessage(err, { fallback, translateCode: (c) => translate(issueMessageKey(c)) })` at six call sites.
- `apps/web/src/lib/tokenProvider.ts`, `apps/mobile/lib/tokenProvider.ts`, and `packages/api-client/src/http.ts` each hand-roll a listener set and an in-flight refresh mutex.
- `scripts/verify-workspace.mjs` scans `<app>/src` only; `scripts/verify-instructions.mjs` recognizes only line-leading multi-line lists; `scripts/check-duplication.mjs` compares totals only.

## Goals / Non-Goals

**Goals:**

- Every code on the wire is a shared code; clients never drop one.
- Every guardrail fails when it checks nothing.
- Duplication baseline entries are individually identified, reasoned, and removed when fixed.
- Remove the four duplication smells named in the review.

**Non-Goals:**

- No new i18n catalog entries beyond what existing codes require (the exhaustive catalog tests already cover `ISSUE_CODES` and `PASSWORD_RULE_CODES`).
- No change to the token model, refresh endpoints, or storage keys.
- No change to jscpd thresholds (`minTokens 40`, `minLines 5`) or scan roots.

## Decisions

### D1 — One wire code set in contracts

New `packages/contracts/src/api-errors.ts`:

```ts
export const API_ERROR_CODES = [
  ...ISSUE_CODES,
  ...PASSWORD_RULE_CODES,
] as const;
export type ApiErrorCode = IssueCode | PasswordRuleCode;
export interface ApiValidationIssue {
  code: ApiErrorCode;
  path: Array<string | number>;
  message: string;
}
export function isIssueCode(v: string): v is IssueCode;
export function isPasswordRuleCode(v: string): v is PasswordRuleCode;
export function isApiErrorCode(v: string): v is ApiErrorCode;
export function toApiErrorCode(v: string): ApiErrorCode; // unknown → 'INVALID_VALUE'
export function apiErrorMessageKey(
  code: ApiErrorCode,
): IssueMessageKey | PasswordMessageKey;
```

The two code lists share no member today; a contracts test asserts they stay disjoint so `apiErrorMessageKey` is unambiguous.

_Alternative rejected:_ add password codes to `ISSUE_CODES`. That would make sheet-engine validation results able to carry password codes and blur two catalogs that are rendered differently.

### D2 — Normalize on both ends

- **API:** `validation-pipe.ts` maps `whitelistValidation` → `UNKNOWN_PROPERTY`, keeps password-rule expansion, keeps `context.code` only when `isApiErrorCode`, and otherwise emits `INVALID_VALUE`. `ValidationPipeIssue` becomes `ApiValidationIssue`.
- **Client:** `extractIssues` keeps any issue whose `code` is a string, passing it through `toApiErrorCode`; a missing `message` becomes `''`. `ApiError.codes: ApiErrorCode[]`, `ApiError.issues: ApiValidationIssue[]`. Defence in depth: an older API or a non-pipe `BadRequestException` cannot make a code disappear.

### D3 — App error formatter built once

`packages/api-client` exports `createApiErrorFormatter(translate: (key: MessageKey) => string)` returning `(error: unknown, fallback: string) => string`, implemented on `formatApiErrorMessage` + `apiErrorMessageKey`. Each app exports `formatApiError = createApiErrorFormatter(translate)` from its i18n module; call sites become `formatApiError(err, fallback)`. The symbol is added to `scripts/duplicate-exports.baseline.json` with the same reason class as `translate` (binding to the app-local catalog).

### D4 — Issue paths

`formatIssuePath(path)` in `packages/contracts/src/issues.ts`: string segments joined by `.`, numeric segments as `[n]` (`['tabs', 0, 'sections', 1, 'id']` → `tabs[0].sections[1].id`); empty path → `''`. `JsonModal` renders `${path}: ${message}` or just `message`.

### D5 — Linear base-URL trim

`normalizeBaseUrl` trims, then strips trailing `/` with an index loop (`while (end > 0 && s.charCodeAt(end - 1) === 47) end--`). No regex.

### D6 — Session helpers in api-client

New `packages/api-client/src/session.ts`:

- `singleFlight<T>(task: () => Promise<T>): () => Promise<T>` — concurrent callers share one promise; the slot clears on settle.
- `createSessionEmitter()` → `{ notify(session | null), subscribe(listener): () => void }` with `SessionListener` type.

`http.ts` uses `singleFlight` for its refresh retry; both token providers use both helpers. `WebSessionListener` / `MobileSessionListener` become the shared `SessionListener`.

### D7 — Boundary scan covers the whole app

`verify-workspace.mjs` lists source files from the app root, skipping `node_modules`, `dist`, `dist-test`, `build`, `coverage`, `.expo`, `.turbo`, `android`, `ios`, `generated`, and dot-directories. An app with zero scanned files is an error. The unreachable classification branch is deleted.

### D8 — Instruction check covers every mention

`verify-instructions.mjs` scans the root `AGENTS.md`, each app `AGENTS.md`, `openspec/config.yaml`, and `README.md`:

1. **Existence** — every `packages/<name>` token and every `@master-sheet/<name>` token must name a workspace on disk.
2. **Inventories** — existing line-leading lists, `packages/: a, b` lists, and markdown tables whose rows start with a `packages/<name>` cell must list the full set, unless the line immediately preceding the list/table is `<!-- package-inventory: subset -->`.
3. **Non-vacuous** — fails when zero inventories are checked, and fails when `README.md` contains no complete inventory (the canonical map).

Logic is exported as a pure function so `scripts/verify-instructions.test.mjs` can run fixtures; `test:scripts` runs all `scripts/*.test.mjs`.

### D9 — Fingerprinted, reasoned, shrink-only clone baseline

`check-duplication.mjs` computes each clone's id as a short SHA-1 of the sorted repo-relative file pair plus the whitespace-collapsed fragment. Baseline schema:

```json
{ "minTokens": 40, "minLines": 5, "expectedCount": N,
  "clones": [{ "id", "firstFile", "secondFile", "lines", "tokens", "reason" }] }
```

Failures: an observed id not in the baseline (new clone); a baseline id not observed (stale — remove it); an empty `reason`; `expectedCount` ≠ entry count. `--update-baseline` rewrites entries, carrying forward reasons by id and leaving new entries with `"reason": ""` so the next check forces an author to write one. File paths are full repo-relative paths. Comparison logic is a pure exported function tested with fixtures.

### D10 — Remaining cleanups

- `structure-editor.ts` replaces `collectAllFields(collectTopLevelFields(...))` with `collectFields` from contracts where the traversal is identical.
- `start-dbhub.mjs` spawns `pnpm dlx @bytebase/dbhub` (`pnpm.cmd` on Windows).

## Risks / Trade-offs

- **Users see generic messages for some API errors** (e.g. invalid email now shows the localized `INVALID_VALUE` text instead of class-validator English) → accepted by the owner; clients still validate locally first, so this path is rare.
- **Fragment-based clone ids change when a cloned block is edited** → that surfaces as one stale + one new entry, which is the desired review moment; `--update-baseline` carries reasons forward only for unchanged ids.
- **Existence check may flag prose placeholders** such as `packages/<name>` → the token regex excludes `<`, and genuine references must exist anyway.
