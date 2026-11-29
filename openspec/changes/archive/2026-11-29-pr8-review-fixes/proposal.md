## Why

The review of PR #8 (archived changes `p1`–`p5`) found that several of the new contracts and guardrails do not do what their specs promise:

- password-rule codes emitted by the API are silently dropped by `@master-sheet/api-client`, so login and registration never localize them;
- the application boundary check scans zero mobile files, `pnpm verify:instructions` checks zero enumerations, and the duplication baseline carries no reasons and never forces a shrink;
- the web JSON import modal discards the issue path;
- agent docs omit `@master-sheet/api-client` and point at removed agent directories;
- CodeQL flags a polynomial regular expression in `normalizeBaseUrl`.

The review also listed four duplication smells that this change removes while the code is open.

**Depends on:** `p1-fix-agent-context`, `p2-shared-domain-rules`, `p3-shared-structure-editor`, `p4-typed-api-client`, `p5-drift-guardrails` (all archived).

## What Changes

- Add a single wire-level error code set (`API_ERROR_CODES` = issue codes + password-rule codes) and a code→message-key resolver to `@master-sheet/contracts`.
- The API global `ValidationPipe` emits only codes from that set: password rules keep their rule codes, `forbidNonWhitelisted` violations become `UNKNOWN_PROPERTY`, and any other unrecognized constraint becomes `INVALID_VALUE`.
- `@master-sheet/api-client` preserves every wire code and maps any unrecognized code to `INVALID_VALUE` instead of dropping it.
- Web and mobile render API errors through one app-local `formatApiError` wrapper that resolves both issue and password codes.
- Add `formatIssuePath` to `@master-sheet/contracts`; the web JSON import modal renders `path: message`.
- Replace the regex in `normalizeBaseUrl` with a linear trim.
- `verify-workspace` scans each whole application directory (fails if an app yields no files); dead branch removed.
- `verify-instructions` checks every `packages/<name>` mention for existence, treats markdown tables as inventories (with an explicit subset marker), and fails when nothing is checked.
- `check-duplication` compares clone sets by fingerprint: new clones fail, stale entries fail, every entry needs a `reason`.
- Cleanups: shared `singleFlight` / session-listener helpers in `api-client` used by the transport and both token providers; `structure-editor` reuses `collectFields`; the postgres MCP launcher uses `pnpm dlx`.
- Docs: `AGENTS.md` (api-client responsibilities + dependency direction), `README.md` agent-instructions line, `docs/api/contracts.md` validation envelope.

## Workspace Impact

| concern introduced                                     | owning workspace                       | notes                                   |
| :----------------------------------------------------- | :------------------------------------- | :-------------------------------------- |
| wire error code set, code→message-key resolver         | `packages/contracts`                   | consumed by api, api-client, web, mobile |
| issue path formatting                                  | `packages/contracts`                   | platform-neutral display helper         |
| error-code normalization on the client                 | `packages/api-client`                  | transport concern                        |
| single-flight + session listener helpers               | `packages/api-client`                  | consumed by transport, web, mobile providers |
| error message wrapper (`formatApiError`)               | each application                       | binds the app-local i18n catalog only   |
| guardrail rules                                        | `scripts/`                             | root tooling                            |

No new package. No database change.

## Capabilities

### New Capabilities

<!-- None. -->

### Modified Capabilities

- `shared-domain-contracts`: wire validation issues use only shared codes (unknown → `INVALID_VALUE`), password-rule codes reach clients, and issue paths are rendered.
- `monorepo-toolchain`: instruction-consistency check covers every package mention and cannot pass vacuously; the boundary check covers every app file; the copy-paste baseline is fingerprinted, reasoned, and shrink-only.

## Impact

- `apps/api/src/common/validation-pipe.ts` (+ tests); `docs/api/contracts.md`.
- `packages/contracts`: `issues.ts`, `messages.ts`, new path helper (+ tests).
- `packages/api-client`: `errors.ts`, `http.ts`, new `session.ts` (+ tests).
- `apps/web`, `apps/mobile`: token providers, login/register/builder/verify-email call sites, `JsonModal.tsx`, new `lib/apiErrors.ts`.
- `packages/sheet-engine/src/structure-editor.ts`.
- `scripts/verify-workspace.mjs`, `scripts/verify-instructions.mjs`, `scripts/check-duplication.mjs`, `scripts/duplication.baseline.json` (+ script tests).
- `AGENTS.md`, `README.md`, `.agent/plugins/postgres-db/start-dbhub.mjs`.
- Behaviour change visible to users: API validation failures that previously showed raw English class-validator text now show the localized `INVALID_VALUE` / `UNKNOWN_PROPERTY` / password-rule message.
