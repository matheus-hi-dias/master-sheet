---
description: Run Master-Sheet roadmap items sequentially through OpenSpec + Superpowers disciplines and PR/CI gates in Antigravity
---

Execute the Master-Sheet roadmap queue (`docs/roadmap.md`) sequentially through the OpenSpec lifecycle using Superpowers engineering disciplines and a mandatory branch -> PR -> GitHub CI -> merge flow. Never create `docs/superpowers/` (`specs/` or `plans/`) and never commit or push directly to `develop` or `main`.

> **Tip for Antigravity:** Pair this workflow with `/goal` when running multiple `queued` items continuously so execution advances automatically from one item to the next until blocked or complete.

**Steps**

1. **Inspect Roadmap & Active OpenSpec Changes**
   - Read `docs/roadmap.md` (specifically the **Execution Queue** table and the detailed breakdown for the candidate item).
   - Run `openspec list --json` to check active changes under `openspec/changes/`.

2. **Select Next Unblocked Item & Create Branch**
   - First, resume any item marked `in-progress` whose dependencies are `done`.
   - Otherwise, pick the first item in **Execution Queue** order whose status is `queued` or `needs-brainstorming` and whose `Depends On` items are all `done`.
   - If no unblocked items remain (`queued` / `in-progress` / `needs-brainstorming`), report that the executable roadmap queue is complete and stop.
   - If the selected item is `queued` or `in-progress`:
     - Verify the working tree is clean (`git status --porcelain`).
     - Update local `develop` (`git switch develop; git pull --ff-only origin develop`) and create/switch to its compliant `<type>/<kebab-case-slug>` branch from `develop` (`fix/` for `fix-*` slugs without repeating `fix-`, `feat/` for features, `chore/` / `ref/` / `docs/` as appropriate — matching the `Branch` column in `docs/roadmap.md`). Never commit directly on `develop` or `main`.

3. **Gate on `needs-brainstorming`**
   - If the selected item has status `needs-brainstorming`:
     - **STOP autonomous execution.**
     - Invoke `superpowers:brainstorming` with the user to resolve the item's **Open Decisions for Brainstorming** (plus any cross-workspace ownership from `AGENTS.md`).
     - Record the agreed decisions in `docs/roadmap.md` (never in `docs/superpowers/`) and update the item's status from `needs-brainstorming` to `queued`.
     - Once approved, switch to Step 2's branch creation and continue to Step 4.

4. **Propose (`openspec/changes/<slug>/`)**
   - Mark the item `in-progress` in `docs/roadmap.md`.
   - If `openspec/changes/<slug>/` does not exist yet:
     - Run `openspec new change "<slug>"`.
     - Loop over artifacts using `openspec status --change "<slug>" --json` and `openspec instructions <artifact-id> --change "<slug>" --json`:
       - `proposal.md` MUST include `## Workspace Impact` naming the owning workspace for every shared concern or explicitly stating none.
       - `design.md` captures technical architecture, invariants, and edge cases.
       - `specs/<capability>/spec.md` defines delta requirements against `openspec/specs/`.
       - `tasks.md` breaks implementation into verifiable, test-backed tasks (`- [ ]`).
     - Validate strictly before coding:
       ```powershell
       openspec validate "<slug>" --type change --strict
       ```

5. **Apply (`openspec-apply` + Superpowers Execution Disciplines)**
   - Run `openspec instructions apply --change "<slug>" --json` and read every file listed in `contextFiles`.
   - Implement tasks sequentially:
     - For bug fixes (Phase 0 or discovered defects), apply `superpowers:systematic-debugging` to confirm root cause before patching.
     - For new behavior and bug fixes alike, apply `superpowers:test-driven-development` (write failing test -> verify failure -> implement minimal fix -> verify pass).
     - Update `- [ ]` to `- [x]` in `openspec/changes/<slug>/tasks.md` immediately after each task passes.
   - If implementation reveals a blocking spec gap or architectural conflict, pause and update the OpenSpec change artifacts (or ask the user if it changes product intent).

6. **Local Pre-Push Verification (Fast & Token-Efficient)**
   - Before committing/pushing, run and observe passing output for the fast local gate (leaving the full monorepo matrix and CodeQL to GitHub CI):
     - Targeted `pnpm --filter <workspace> check-types` and `pnpm --filter <workspace> test` for every impacted workspace
     - `pnpm verify:invariants` (`verify:workspace`, `test:scripts`, `verify:instructions`, `check:export-overlap`, `check:duplication`)
     - `pnpm format:check`
     - `pnpm verify:design-system` (whenever tokens or shared primitives in `packages/design-tokens` or `packages/ui` were touched)
     - `openspec validate "<slug>" --type change --strict`
   - If any local gate fails, debug and fix before pushing. If blocked after reasonable retries, pause and report the exact failure.

7. **Review, Sync, Archive, Commit, Push & Open PR to `develop`**
   - Run a code review against repo standards (`AGENTS.md`) and the change's delta specs (`code-review` / `superpowers:requesting-code-review`) and resolve any blockers.
   - Sync delta specs from `openspec/changes/<slug>/specs/` into `openspec/specs/<capability>/spec.md`.
   - Update `docs/api/contracts.md`, `README.md`, or app READMEs if API routes, env vars, or workspace packages changed.
   - Archive the change by moving `openspec/changes/<slug>` to `openspec/changes/archive/YYYY-MM-DD-<slug>`.
   - Update `docs/roadmap.md`: mark the item `done` in the Execution Queue and add a concise bullet under **Current Baseline (Delivered)**.
   - Commit on the `<type>/<slug>` branch using Conventional Commits (e.g., `fix(web): ...`, `feat(api): ...`).
   - Push the branch (`git push -u origin <branch>`) and open a Pull Request explicitly targeting `develop` using GitHub MCP `create_pull_request` with `base: "develop"` (or `gh pr create --base develop`). Because `main` is the repository's default branch, omitting the base branch would wrongly target `main`.

8. **GitHub CI/CD Gate & Merge to `develop`**
   - Wait for GitHub Actions (`.github/workflows/ci.yml`) to complete using a timer (`schedule`, e.g., 120–180s; never tight-loop poll) and inspect all check runs via GitHub MCP `pull_request_read` with `method: "get_check_runs"`.
   - If checks are still in progress, schedule another wait.
   - If any GitHub CI check fails:
     - Inspect the failed check run summary and annotations from `get_check_runs`, and when `gh` CLI is authenticated, inspect exact failure logs via `gh run view <run-id> --log-failed` (otherwise reproduce that exact CI job command locally).
     - Fix the issue on the same `<type>/<slug>` branch, re-run the affected local check, commit, push, and re-verify GitHub CI via `get_check_runs`.
   - **Merge authorization:** Merge the PR into `develop` (via GitHub MCP `merge_pull_request`, or pause if human approval is required by branch protection) **only** when **both** local agent checks **and** all GitHub Actions CI checks (`lint`, `test`, `build`, `check:web-bundle`, `check-types`, `design-system`, `format`, `workspace-invariants`, `CodeQL`) have passed.
   - Pull updated `develop` locally (`git switch develop; git pull --ff-only origin develop`).

9. **Advance Automatically**
   - Immediately loop back to **Step 1** to pick up the next unblocked `queued` item (branching fresh from the newly updated `develop`) until no unblocked `queued` items remain (or a `needs-brainstorming` gate / failing verification stops the loop).

**Release to `main` Policy**

- Individual roadmap changes always merge into `develop` first — never open individual feature/fix PRs directly against `main` (always pass `--base develop` / `base: "develop"`).
- Promote `develop` -> `main` via a dedicated release Pull Request when either:
  1. **Module-scoped release:** a single module (e.g., Model Builder, Sheets, Auth, Campaigns) has accumulated enough cohesive new code/value on `develop` to justify releasing on its own; or
  2. **Multi-module batched release:** smaller changes across multiple modules are grouped together into a single release PR to `main`.
- Every release PR (`develop` -> `main`) must pass all GitHub CI checks before merging and MUST be merged using a **merge commit** (never squash/rebase, and never delete `develop`).
- **Human authorization required for `main`:** Agents MUST NOT merge PRs targeting `main` (`develop` -> `main` or `release-please` PRs) autonomously — only open/verify them and wait for explicit user authorization or manual merge.
- Merging a release PR into `main` triggers `.github/workflows/release-please.yml`, which opens or updates the automated Release PR (updating `CHANGELOG.md`, `.release-please-manifest.json`, all `package.json` files, and `apps/mobile/app.json`) and publishes the `vX.Y.Z` Git tag and GitHub Release once merged.
