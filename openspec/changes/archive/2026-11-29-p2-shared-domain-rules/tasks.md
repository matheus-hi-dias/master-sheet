## 1. Shared field metadata

- [x] 1.1 Add `packages/contracts/src/metadata.ts` exporting `NUMERIC_FIELD_TYPES`, `FIELD_TYPE_CODES` (derived from `SUPPORTED_FIELD_TYPES`), and `FIELD_TYPE_MESSAGE_KEYS`.
- [x] 1.2 Export the module from `packages/contracts/src/index.ts`.
- [x] 1.3 Add a spec asserting `FIELD_TYPE_CODES` covers `SUPPORTED_FIELD_TYPES` exhaustively.
- [x] 1.4 Delete `NUMERIC_FIELD_TYPES` from `apps/web/src/features/builder/lib/structureOps.ts` and import it from contracts.
- [x] 1.5 Delete `NUMERIC_FIELD_TYPES` and `FIELD_TYPE_LABELS` from `apps/mobile/lib/builder/structureOps.ts` and import the shared subset.
- [x] 1.6 Replace the hardcoded `FIELD_TYPES` array in `apps/web/src/features/builder/lib/structureImport.ts` with `SUPPORTED_FIELD_TYPES`.

## 2. Message codes and per-app catalogs

- [x] 2.1 Add `packages/contracts/src/messages.ts` with the key builders for `fieldType.*`, `password.*`, and `issue.*`.
- [x] 2.2 Add `apps/web/src/lib/i18n/pt-BR.ts` and a `translate(key)` helper with fallback to the key.
- [x] 2.3 Add `apps/mobile/lib/i18n/pt-BR.ts` with the same key set and fallback.
- [x] 2.4 Replace every `FIELD_TYPE_LABELS` read in the mobile builder with `translate(fieldTypeMessageKey(code))`.
- [x] 2.5 Replace any hardcoded issue message rendering in web with catalog lookup by issue code, keeping the path-based field association.

## 3. Single password policy

- [x] 3.1 Add `packages/contracts/src/password.ts` exporting `PASSWORD_RULES`, `passwordPolicySchema`, `PASSWORD_POLICY_PATTERN`, and `PASSWORD_RULE_CODES`.
- [x] 3.2 Add `password-policy.spec.ts` asserting the exported pattern and the rule list agree over a fixture corpus of accepted and rejected passwords.
- [x] 3.3 Refactor `apps/api/src/auth/dto/register.dto.ts` to use `PASSWORD_POLICY_PATTERN` in `@Matches` and return the rule code alongside the message.
- [x] 3.4 Refactor `apps/web/src/features/auth/schemas/authSchema.ts` to derive `registerSchema` from `passwordPolicySchema` and drop the five local regex rules.
- [x] 3.5 Add password-policy validation to `apps/mobile/app/login.tsx` registration path using `passwordPolicySchema`, rendering messages through the mobile catalog.
- [x] 3.6 Add an API spec asserting a policy-violating password is rejected with the expected rule code.
- [x] 3.7 Delete the local `passwordRules` and `passwordRulesText` constants from web.

## 4. Template summary helpers

- [x] 4.1 Add `totalFields` and `collectTabFieldLabels` to `packages/contracts/src/summary.ts` with unit tests.
- [x] 4.2 Export them from the contracts index.
- [x] 4.3 Remove both functions from `apps/mobile/services/templates.ts` and update its consumers to import from contracts.
- [x] 4.4 Confirm no other application implements an equivalent projection (grep for `tabs.reduce` / `sections.reduce`).

## 5. Validation

- [x] 5.1 Run `pnpm check-types`, `pnpm lint`, and `pnpm test` for the three apps and the two shared packages.
- [x] 5.2 Run `pnpm verify:workspace` and `pnpm verify:instructions`.
- [x] 5.3 Confirm `packages/contracts` still imports no DOM, Node, React Native, or server framework module.
- [x] 5.4 Run `openspec validate p2-shared-domain-rules --strict`.
