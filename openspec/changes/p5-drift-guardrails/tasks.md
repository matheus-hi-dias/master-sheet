## 1. Derive the shared package set

- [ ] 1.1 Replace the `SHARED_PACKAGES` array in `scripts/verify-workspace.mjs` with a derivation from `readdirSync('packages')`.
- [ ] 1.2 Add `CONFIG_ONLY_PACKAGES` with `eslint-config` and `typescript-config`, documented in a comment.
- [ ] 1.3 Assert that every directory under `packages/` is either a runtime package or classified as configuration-only.

## 2. Fail closed on unknown packages

- [ ] 2.1 Change the allowed-dependency lookup so a missing entry is an error naming the package and the expected declaration.
- [ ] 2.2 Declare `[]` explicitly for `contracts` and `design-tokens`, and the permitted edges for `sheet-engine`, `ui`, and `api-client`.
- [ ] 2.3 Add a cycle check over the `@master-sheet/*` dependency edges.
- [ ] 2.4 Add a rule that no package may depend on an application.
- [ ] 2.5 Add a fixture test that a synthetic undeclared package fails verification.

## 3. Export-overlap detection

- [ ] 3.1 Add `scripts/check-export-overlap.mjs` parsing exported symbol names per application.
- [ ] 3.2 Generate the initial `scripts/duplicate-exports.baseline.json` with a reason for every accepted overlap.
- [ ] 3.3 Fail when a new overlap appears, when a baselined overlap disappears, and when the baseline length changes.
- [ ] 3.4 Confirm `structureOps`, `totalFields`, and the transport symbols no longer appear after `p3` and `p4`.

## 4. Copy-paste baseline

- [ ] 4.1 Add `jscpd` as a root devDependency and `scripts/check-duplication.mjs` wrapping it with the agreed threshold.
- [ ] 4.2 Commit the initial baseline report under `scripts/duplication.baseline.json`.
- [ ] 4.3 Fail when clone count or duplicated line count increases above the baseline.

## 5. Cross-platform coverage tests

- [ ] 5.1 Add a web test asserting the field renderer handles every `FIELD_TYPE_CODES` entry.
- [ ] 5.2 Add a mobile test asserting the native field renderer handles every `FIELD_TYPE_CODES` entry.
- [ ] 5.3 Add tests asserting the `pt-BR` catalogs cover every shared message key.
- [ ] 5.4 Confirm neither test imports the other application.

## 6. CI wiring

- [ ] 6.1 Add root scripts: `check:export-overlap`, `check:duplication`, and a combined `verify:invariants`.
- [ ] 6.2 Add a `workspace invariants` job to `.github/workflows/ci.yml` running the four cheap checks without a build.
- [ ] 6.3 Document the new checks in `README.md § Workspace conventions` and in the placement rule in `AGENTS.md`.

## 7. Validation

- [ ] 7.1 Run `pnpm verify:workspace`, `pnpm verify:instructions`, `pnpm check:export-overlap`, and `pnpm check:duplication`.
- [ ] 7.2 Temporarily add a duplicate export in a scratch branch and confirm the check fails, then revert.
- [ ] 7.3 Run `pnpm format:check` and `openspec validate p5-drift-guardrails --strict`.
