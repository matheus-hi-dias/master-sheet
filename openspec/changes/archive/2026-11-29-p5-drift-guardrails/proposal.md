## Why

Every guardrail in the repository is a deny-list of instances that were already fixed:

```
  scripts/verify-workspace.mjs        SHARED_PACKAGES = 4 hardcoded paths
  scripts/check-shared-primitives.mjs PRIMITIVES = 4 hardcoded names
                                      LEGACY_PATHS = 7 hardcoded files
  scripts/check-token-drift.mjs       token colours only
```

A new package is invisible to the boundary rules until someone edits the array. `SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS` returns an empty allowlist for an unknown package, so an undeclared package silently passes. And nothing detects the pattern that produced every remediation change: **two applications exporting the same surface**.

The four guardrails cover four axes. `p2`–`p4` close seven more by hand. This change makes the guardrails generalize, so the next axis is caught by a rule instead of by an audit.

**Depends on:** `p1-fix-agent-context`, `p3-shared-structure-editor`, `p4-typed-api-client`.

## What Changes

- Derive the shared package set from `packages/` on disk instead of a hardcoded array, with an explicit, documented classification for config-only packages (`eslint-config`, `typescript-config`).
- Make the dependency-direction check **fail closed on unknown**: a package with no declared allowed-dependency entry is an error, not an empty allowlist.
- Add a cross-application export-overlap detector with a committed baseline, so a new duplicated domain module fails CI while the deliberately app-local adapters stay allowed with a recorded reason.
- Add a copy-paste baseline (jscpd) so new clones above a threshold fail while existing debt is tolerated and visible.
- Add per-application exhaustive field-type coverage tests against the shared `FIELD_TYPE_CODES`, giving cross-platform parity without a cross-application import.
- Add a `workspace invariants` CI job running the new checks.

## Workspace Impact

| concern introduced                               | owning workspace                   | notes                                 |
| :----------------------------------------------- | :--------------------------------- | :------------------------------------ |
| shared-package classification and boundary rules | `scripts/verify-workspace.mjs`     | root tooling                          |
| export-overlap detector and baseline             | `scripts/` + root tooling          | new                                   |
| copy-paste baseline                              | root tooling (jscpd devDependency) | new                                   |
| field-type coverage parity tests                 | each application                   | one test per app; no cross-app import |
| CI wiring                                        | `.github/workflows/ci.yml`         | new job                               |

No application logic changes. No new runtime package.

## Capabilities

### New Capabilities

<!-- None. -->

### Modified Capabilities

- `monorepo-toolchain`: adds the requirements that the shared package set is derived from the workspace, that unknown packages fail closed, and that duplicate implementations across applications are detected rather than audited.

## Impact

- `scripts/verify-workspace.mjs`: package-set derivation, fail-closed dependency map, generic direction and cycle rules.
- New `scripts/check-export-overlap.mjs` and `scripts/duplicate-exports.baseline.json`.
- New `scripts/check-duplication.mjs` (jscpd wrapper) and a committed baseline report.
- Root `package.json`: new scripts, `jscpd` devDependency.
- `.github/workflows/ci.yml`: new `workspace invariants` job.
- `apps/web` and `apps/mobile`: one field-type coverage test each.
- Risk: a baseline file can become a parking lot for debt. Mitigation: every baseline entry carries a reason, the count is asserted, and the review stance treats an unexplained baseline addition as a blocker.
