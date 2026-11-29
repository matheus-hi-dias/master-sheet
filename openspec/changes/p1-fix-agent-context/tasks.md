## 1. Single authoritative package map

- [ ] 1.1 Add an explicit `## Workspace conventions` anchor note in `README.md` stating that it is the authoritative package map for agents and humans.
- [ ] 1.2 Replace the `packages/: ui, eslint-config, typescript-config` line in `openspec/config.yaml` with a pointer to `README.md § Workspace conventions` plus a capability-level summary that names no paths.
- [ ] 1.3 Replace the `Packages/Apps Structure` inventory in `AGENTS.md` with per-package _responsibility_ descriptions (no paths) and a pointer to the README for the authoritative list.
- [ ] 1.4 Confirm no other agent-facing file restates the package set (`apps/*/AGENTS.md`, `.opencode/skills/*/SKILL.md`).

## 2. Placement decision gate

- [ ] 2.1 Enable `rules:` in `openspec/config.yaml` with a `proposal` rule requiring a `## Workspace Impact` section.
- [ ] 2.2 Add the placement decision table to `AGENTS.md` (trigger → owning workspace) exactly as designed in D4.
- [ ] 2.3 Add the "second copy stops the work" rule next to the table.
- [ ] 2.4 Update the `Workflow & Agent Instructions` section: placement decision becomes step 1; `pnpm verify:workspace` and `pnpm verify:instructions` become the final step before commit.
- [ ] 2.5 Add the concurrent-drafts rule: `pN-` naming, `Depends on:` line, and "only the change being applied is authoritative".

## 3. Remove the regression vectors

- [ ] 3.1 Remove "formula parsing" from the "place complex business rules in pure NestJS Services" line in `AGENTS.md`; replace with "consume `@master-sheet/sheet-engine`".
- [ ] 3.2 Remove the `src/services/ (or src/api/) for API communication` recipe from `apps/web/AGENTS.md`; replace with a pointer to the shared transport rule.
- [ ] 3.3 Add the matching boundary/placement note to `apps/mobile/AGENTS.md`.
- [ ] 3.4 Add `apps/api/AGENTS.md` note that domain rules are consumed from `packages/contracts` and `packages/sheet-engine`, never re-implemented in a service.

## 4. Review stance

- [ ] 4.1 Extend the `Review Stance` blocker list with: duplicated domain logic, a shared concern living in an application, and an instruction or spec rule with no enforcing check.

## 5. Instruction consistency check

- [ ] 5.1 Add `scripts/verify-instructions.mjs` scanning `AGENTS.md`, `apps/*/AGENTS.md`, and `openspec/config.yaml` for `packages/<name>` tokens and comparing against `readdirSync('packages')`.
- [ ] 5.2 Add `"verify:instructions": "node scripts/verify-instructions.mjs"` to the root `package.json`.
- [ ] 5.3 Add a `Verify instruction layer` step to `.github/workflows/ci.yml` before the Turborepo tasks.
- [ ] 5.4 Run `pnpm verify:instructions` and `pnpm verify:workspace` locally and confirm both pass.

## 6. Validation

- [ ] 6.1 Run `openspec validate p1-fix-agent-context --strict`.
- [ ] 6.2 Confirm the new proposal rule is visible: `openspec instructions proposal --change p2-shared-domain-rules --json` includes the Workspace Impact rule.
- [ ] 6.3 Run `pnpm format:check` and fix any formatting drift in the edited markdown.
