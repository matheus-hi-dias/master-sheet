## Why

The last three archived changes (`workspace-hygiene`, `shared-domain-packages`, `shared-ui-layer`) each removed a duplicated concept from the code and added a structural guardrail. None of them updated the layer that _produces_ the duplication: the instructions an agent reads before writing code. Three statements in that layer still actively regenerate the defect:

- `openspec/config.yaml` — injected into every proposal — declares `packages/: ui, eslint-config, typescript-config`, and was last edited on 2026-09-24, before any shared package existed.
- `AGENTS.md` instructs agents to place "formula parsing" in "pure NestJS Services", which is precisely the third copy that `shared-domain-packages` had to delete.
- `apps/web/AGENTS.md` instructs agents to use `src/services/` for API communication, which is precisely how the planned `api-client` was lost.

Nothing verifies the instruction layer, so this drift is invisible to `verify:workspace` and `verify:design-system`. Because this fix costs only text files and a small check, it lands before the migrations that depend on it.

**Depends on:** nothing. **Blocks:** `p2`, `p3`, `p4`, `p5`.

## What Changes

- Make `README.md § Workspace conventions` the single authoritative package map. Remove the duplicated inventory from `openspec/config.yaml` and `AGENTS.md`; both point at the README instead of restating it.
- Update the `openspec/config.yaml` project context so it no longer describes a three-package workspace, and enable the `rules:` hook: a proposal MUST contain a **Workspace Impact** section answering where new logic lives.
- Add a positive placement rule to `AGENTS.md`: platform-neutral logic consumed by two or more workspaces lives in `packages/`, expressed as a decision table with concrete triggers (HTTP transport, structure mutation, field metadata, domain rules, tokens, primitives) rather than an abstract "do not duplicate".
- Remove the two regression vectors in `AGENTS.md` ("formula parsing" in NestJS services) and `apps/web/AGENTS.md` (`src/services/` for API communication), and add the matching boundary note to `apps/mobile/AGENTS.md`.
- Turn the `AGENTS.md` workflow into a gate: placement decision first, verification commands as numbered steps, and an explicit rule that only the change currently being applied is authoritative while other drafts exist.
- Extend the `Review Stance` blocker list with duplicated domain logic and broken workspace boundaries.
- Add `scripts/verify-instructions.mjs` and `pnpm verify:instructions`, wired into CI, that fails when any agent-facing document enumerates a `packages/` set that differs from the filesystem.

## Capabilities

### New Capabilities

<!-- None. This change alters how work is specified, not runtime behavior. -->

### Modified Capabilities

- `monorepo-toolchain`: adds the requirements that the agent instruction layer has a single authoritative source, that placement is decided and recorded before implementation, and that every workspace rule ships with its automated enforcement.

## Impact

- Documentation/instruction: `AGENTS.md`, `apps/web/AGENTS.md`, `apps/mobile/AGENTS.md`, `openspec/config.yaml`, `README.md` (pointer note only).
- Tooling: new `scripts/verify-instructions.mjs`, root `package.json` script, `.github/workflows/ci.yml` step.
- No application code, no package code, no runtime behavior, no database changes.
- Risk: low. The only behavioral effect is that future proposals must answer a placement question, which is the intended outcome.
