## 1. Shared contracts

- [x] 1.1 Add `packages/contracts/src/api-errors.ts` (`API_ERROR_CODES`, `ApiErrorCode`, `ApiValidationIssue`, `isIssueCode`, `isPasswordRuleCode`, `isApiErrorCode`, `toApiErrorCode`, `apiErrorMessageKey`) and export it
- [x] 1.2 Add `formatIssuePath` to `packages/contracts/src/issues.ts`
- [x] 1.3 Contracts tests: disjoint code lists, `toApiErrorCode` fallback, `apiErrorMessageKey` dispatch, `formatIssuePath` cases

## 2. API validation envelope

- [x] 2.1 `validation-pipe.ts`: emit only `ApiErrorCode` (`whitelistValidation` → `UNKNOWN_PROPERTY`, password rules kept, unknown → `INVALID_VALUE`)
- [x] 2.2 API tests for password-rule, unknown-constraint, and whitelist issue codes
- [x] 2.3 Document the global validation envelope and code set in `docs/api/contracts.md`

## 3. API client

- [x] 3.1 Replace the regex in `normalizeBaseUrl` with a linear trim; test with a long run of `/`
- [x] 3.2 `errors.ts`: preserve all codes via `toApiErrorCode`; type `codes`/`issues` as `ApiErrorCode`/`ApiValidationIssue`; add `createApiErrorFormatter`
- [x] 3.3 Add `session.ts` (`singleFlight`, `createSessionEmitter`, `SessionListener`); use `singleFlight` in `http.ts`
- [x] 3.4 api-client tests for password codes, unknown → `INVALID_VALUE`, formatter, `singleFlight`, emitter

## 4. Web and mobile

- [x] 4.1 Export `formatApiError` from each app's i18n module and replace every `formatApiErrorMessage(..., translateCode)` call site
- [x] 4.2 Add `formatApiError` to `scripts/duplicate-exports.baseline.json` with a reason
- [x] 4.3 Rewrite web and mobile token providers on `singleFlight` + `createSessionEmitter`; keep existing provider tests green
- [x] 4.4 `JsonModal.tsx` renders `formatIssuePath(issue.path): message`; add/adjust test

## 5. Guardrail scripts

- [x] 5.1 `verify-workspace.mjs`: scan whole app directories with exclusions, fail on zero files, remove unreachable branch; fixtures in `verify-workspace.test.mjs`
- [x] 5.2 `verify-instructions.mjs`: existence check for every package mention, table inventories with subset marker, non-vacuous failure; export pure function and add `verify-instructions.test.mjs`
- [x] 5.3 `check-duplication.mjs`: fingerprinted clone ids, new/stale/missing-reason/expectedCount failures, reason-preserving `--update-baseline`; export pure comparison and add `check-duplication.test.mjs`
- [x] 5.4 `test:scripts` runs every `scripts/*.test.mjs`
- [x] 5.5 Mark the AGENTS.md Workspace Placement table as a subset inventory

## 6. Cleanups

- [x] 6.1 `structure-editor.ts` reuses `collectFields` from contracts
- [x] 6.2 `start-dbhub.mjs` uses `pnpm dlx`

## 7. Docs and baseline

- [x] 7.1 `AGENTS.md`: API client responsibilities and dependency direction
- [x] 7.2 `README.md`: replace the `.opencode/` / `.github/` agent-instructions line with the current layout
- [x] 7.3 Regenerate `scripts/duplication.baseline.json` and write a reason for every remaining clone

## 8. Verification

- [x] 8.1 `pnpm verify:invariants` and `pnpm verify:design-system` pass
- [x] 8.2 `pnpm turbo run check-types lint test` pass for all affected workspaces
- [x] 8.3 `openspec validate pr8-review-fixes --strict` passes
