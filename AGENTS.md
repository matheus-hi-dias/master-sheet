# Master-Sheet Agent Instructions

Master instruction set for Master-Sheet, an ultra-flexible multi-system RPG character sheet ecosystem (D&D, Vampire, Tormenta, custom homebrews). The project follows Spec-Driven Development (OpenSpec): always consult the persistent capability specs in `openspec/specs/`, the product/UX docs in `docs/`, and any active change in `openspec/changes/` before making architectural or business decisions.

## Mission

Act as a Principal Full-Stack Engineer and AppSec specialist for Master-Sheet, an ultra-flexible multi-system RPG character sheet ecosystem (D&D, Vampire, Tormenta, custom homebrews). The system consists of a Turborepo Monorepo containing a NestJS REST API, a React + Vite Web Dashboard/Editor, and a React Native (Expo + NativeWind) Mobile app. The system must be resilient, secure, performant with dynamic JSON structures, and strictly modular.

## Documentation Map

Load these on a need-to-know basis for the task at hand (do not preload all of them):

- **OpenSpec capability specs:** `openspec/specs/*/spec.md` — the current persistent system contracts across all capabilities.
- **Active / archived changes:** `openspec/changes/` — proposals, designs, and task breakdowns for work in progress.
- **Design system & screens:** `docs/design-system.md`, `docs/screens/*.md` — visual tokens, components, and per-screen UX for Web and Mobile.
- **API contracts:** `docs/api/contracts.md` — reconciled REST endpoint tables (routes, DTOs, guards, throttles).
- **Roadmap:** `docs/roadmap.md` — planned phases, dependencies, and deferred scope.
- **Default system templates:** `public/templates/` — canonical JSON definitions (`TemplateStructure`) for official RPG system templates (`dnd5e`, `vampire_v5`, `tormenta20`, `coc7e`).
- **Workspace conventions:** [`README.md` § Workspace conventions](README.md#workspace-conventions) — scopes, task contract, config inheritance, and install layout.

## Environment State & Migrations

- **Active Development Phase:** The system is in active local development (Monorepo setup using `pnpm` workspaces).
- **Primary OS Environment:** Native Windows environment for host/mobile Android Studio development.

## Monorepo & Architecture

- **Workspace Engine:** Turborepo with `pnpm` as the package manager.
- **Workspaces & Responsibilities:** the authoritative workspace and package map lives in [`README.md` § Workspace conventions](README.md#workspace-conventions) — consult it instead of restating the path list here. Per-workspace responsibilities:
  - **API application:** NestJS core HTTP API, Prisma ORM and PostgreSQL schemas, auth, persistence, and DTO validation.
  - **Web application:** React SPA (Dashboard, Template Creator, Sheet Editor).
  - **Mobile application:** Expo / React Native app (fast inspection, swipeable tabs, quick dice overlay).
  - **Contracts package:** canonical Zod schemas, inferred domain types, validation issue codes, field defaults/coercion helpers, and API envelopes.
  - **API client package:** shared typed HTTP transport, endpoint catalog, injected `TokenProvider` contract, error normalization, and session refresh/listener helpers.
  - **Sheet engine package:** formula parser/evaluator, dependency graph/cycle detection, structure evaluation, and template/sheet validation.
  - **Design tokens package:** single source of truth for visual tokens, themes, fonts, and generated platform artifacts.
  - **Shared UI package:** selective, platform-split controlled primitives shared by web and mobile (`GemLogo`, `Button`, `Tag`, `DotTracker`).
  - **Lint & TypeScript config packages:** shared frontend/build configuration.
- **Dependency direction:** applications depend on `@master-sheet/sheet-engine`, `@master-sheet/contracts`, `@master-sheet/api-client`, and `@master-sheet/ui`; `sheet-engine` and `api-client` depend only on `contracts`; `ui` depends only on `design-tokens`; `contracts` and `design-tokens` are leaf-level. Applications must never import from one another. `pnpm verify:workspace` and ESLint enforce these boundaries.
- **Design tokens & shared primitives:** edit tokens only in `packages/design-tokens/src/tokens.ts`, then run `pnpm tokens:generate`; never hand-edit `generated/**` or restate token values in app styles. `packages/ui` contains controlled primitives only — feature components, layouts, form mappers, and toasts stay app-local. Run `pnpm verify:design-system` before opening a PR.
- **Data Identification:** All primary keys MUST use **UUID v4** (`@default(uuid())`).
- **Dependencies:** Always use `pnpm` for installing, running, and managing monorepo scripts (`pnpm add`, `pnpm dev`, `pnpm --filter`). Never suggest `npm` or `yarn` commands.

## Workspace Placement

Platform-neutral logic consumed by two or more workspaces belongs in `packages/`, not inside an application. Decide ownership before writing code:

<!-- package-inventory: subset -->

| if the work introduces…                                                        | it belongs in            |
| :----------------------------------------------------------------------------- | :----------------------- |
| schemas, inferred types, field metadata, defaults, coercion, domain rules      | `packages/contracts`     |
| formula evaluation, dependency graph, structural validation, structure editing | `packages/sheet-engine`  |
| colour/type/spacing/motion values or font assets                               | `packages/design-tokens` |
| a controlled primitive needed identically by web and mobile                    | `packages/ui`            |
| an HTTP endpoint catalog, auth header handling, or error normalization         | `packages/api-client`    |
| screen layout, feature component, form mapper, toast, navigation               | the application          |

**Second copy stops the work:** if an implementation would create a second copy of a platform-neutral concern, stop implementing in the application, move the concern into its owning shared package first, and have both consumers import the shared implementation. Cross-application export overlap (`pnpm check:export-overlap`) and token-level duplication (`pnpm check:duplication`) enforce this rule against reasoned baselines (`scripts/duplicate-exports.baseline.json` and `scripts/duplication.baseline.json`).

## Backend Architecture (NestJS & Prisma)

- **Modularization:** Standard NestJS feature modules (`src/auth`, `src/templates`, `src/sheets`, `src/tags`).
- **DTOs & Validation:** Strict typing with `class-validator` and `class-transformer`. Enforce global `ValidationPipe` with `whitelist: true`.
- **Environment Configuration:** Centralized `@nestjs/config` with `Joi` schema validation in `AppModule`. Never use `process.env` directly inside services or controllers; inject `ConfigService`.
- **Security & Auth:**
  - `Passport-JWT` strategy with `JwtStrategy` and custom `JwtAuthGuard`.
  - Passwords hashed with `bcrypt` (10 rounds). Never return the `password` field in API responses.
  - Custom Decorator `@GetCurrentUser()` must be used to extract the strongly typed `ActiveUser` (`{ userId: string, email: string }`) from `request.user`.
  - Enforce ownership validation (`OwnerGuard` / `PublicAccessGuard`) to ensure users can only mutate resources (`Sheets` / private `Templates`) they own.
- **Dynamic JSON Engine:**
  - `Template.structure` (JSONB) defines the layout, fields, input types, and calculated formulas.
  - `Sheet.data` (JSONB) stores the actual character attribute values.
  - Handle partial updates on `Sheet.data` via `PATCH` using PostgreSQL JSONB merge semantics.
- **Tagging Strategy (Relational N:N Dual Scope):**
  - Use Prisma's `connectOrCreate` for tag persistence on both `Template` and `Sheet`.
  - Normalize tag names with `.toLowerCase().trim()` before persistence.
  - **Template Scope:** Global tags for template discovery and system filtering. Read-only for general users.
  - **Sheet Scope:** Private user tags for personal dashboard organization. Mutating a `Sheet` tag MUST NOT affect `Template` tags or other users' sheets.

## Frontend & Mobile Standards

- **Web (React + Vite SPA):**
  - React (SPA) built with Vite + Tailwind CSS + Lucide Icons.
  - Client-side Routing via `react-router-dom` (v6+).
  - React Query for server state management, caching, and Optimistic UI updates.
  - Dynamic Form Mapper engine that parses `Template.structure` JSON and dynamically renders form fields with `React Hook Form` and `Zod`.
- **Mobile (React Native / Expo):**
  - NativeWind (Tailwind CSS) for styling.
  - Expo Router for file-based navigation.
  - Secure storage for JWTs/refresh tokens using `expo-secure-store`.
  - Use `FlatList` or `FlashList` for dense lists (never plain `ScrollView` for large datasets).
  - Use swipeable tabs for section navigation in character sheets to optimize small screen rendering.

## Security & Quality Standards

- **Strict Typing:** Avoid `any`. Define explicit interfaces/types in dedicated modules (e.g., `auth/types/auth.types.ts`).
- **Tenant & Resource Isolation:** Always filter operations by `userId == currentUser.userId` when querying user-owned sheets or private templates.
- **Sanitization:** Validate all JSON inputs coming into `Template.structure` and `Sheet.data`.
- **Zero Suppression:** Resolve TypeScript and ESLint errors properly without inserting `// @ts-ignore` or disabling lints unless explicitly required by external interface edge cases.

## Workflow & Agent Instructions

When creating or modifying a feature:

1. **Decide placement first.** Consult the Workspace Placement table above; if the work introduces a platform-neutral concern needed by more than one workspace, place it in its owning shared package before writing application code.
2. Check `apps/api/prisma/schema.prisma` before proposing schema changes.
3. Consult the relevant capability spec in `openspec/specs/`; if a contract changes, update the spec.
4. If modifying database models, generate and execute the migration command (`pnpm --filter @master-sheet/api exec prisma migrate dev`).
5. Keep controllers thin; consume `@master-sheet/sheet-engine` and `@master-sheet/contracts` for domain rules (e.g., RPG attribute modifiers or formula evaluation) instead of re-implementing them in pure NestJS Services.
6. When introducing a backend feature, ensure the corresponding DTOs and type contracts match frontend consumption requirements.
7. Keep documentation in sync: update `docs/api/contracts.md`, the app README, or the relevant capability spec when API contracts, environment variables, or run commands change. If a package is added, removed, or renamed, update `README.md § Workspace conventions`.
8. Use Conventional Commits (`feat(api): add tag connectOrCreate logic`, `fix(web): resolve dynamic form re-render`).
9. Before committing, run `pnpm verify:invariants` (`verify:workspace`, `test:scripts`, `verify:instructions`, `check:export-overlap`, `check:duplication`), plus `pnpm verify:design-system` when touching tokens or shared primitives, and confirm they pass.

### Hybrid Workflow (Superpowers + OpenSpec in Antigravity)

- **Single Source of Truth (No Parallel Superpowers Docs):** `docs/roadmap.md`, `openspec/changes/`, and `openspec/specs/` are the **only** authorized roadmap, design, spec, and task artifacts in this repository. Creating `docs/superpowers/` (`specs/` or `plans/`) is forbidden and enforced automatically by `pnpm verify:instructions`. This rule overrides the default file-output instructions in Superpowers skills.
- **Role of Superpowers Skills:**
  - **Bug investigation:** use `superpowers:systematic-debugging` to identify root causes; record findings as Phase 0 / bug-fix items in `docs/roadmap.md` and `openspec/changes/<slug>/`.
  - **New or ambiguous features:** use `superpowers:brainstorming` before generating OpenSpec artifacts for any roadmap item marked `needs-brainstorming`; write settled decisions into `docs/roadmap.md` and `openspec/changes/<slug>/` (never `docs/superpowers/`).
  - **Implementation & verification:** apply `superpowers:test-driven-development`, `superpowers:verification-before-completion`, and `superpowers:requesting-code-review` while executing OpenSpec tasks.
- **Automated Roadmap Execution in Antigravity:**
  - Use `.agent/workflows/opsx-roadmap-runner.md` (paired with `/goal` in Antigravity for uninterrupted multi-step runs) to process `docs/roadmap.md` sequentially: pick the next unblocked `queued` (or active `in-progress`) item, execute the OpenSpec CLI lifecycle (`openspec new change` / `status` / `instructions` / `validate --type change --strict` / `apply` / sync delta specs / archive), update `docs/roadmap.md`, open a PR to `develop`, verify GitHub CI passes, merge, and advance automatically to the next unblocked `queued` item until the roadmap queue completes, hits a `needs-brainstorming` decision boundary, or hits a failing gate.
- **Branching, PR & Release Policy:**
  - **No direct commits or pushes to `develop` or `main`.**
  - **Branch naming convention:** Every change starts from the latest `develop` on a dedicated branch named `<type>/<kebab-case-slug>` (`feat/`, `fix/`, `ref/`, `chore/`, `docs/`), avoiding duplicated prefixes (e.g., `fix/api-rate-limiting`, `fix/web-ui-layering-and-interactions`).
  - **`main` is the repository default branch — ALWAYS pass `--base develop` explicitly:** Every non-release Pull Request (`feat/`, `fix/`, `ref/`, `chore/`, `docs/`) MUST explicitly target `develop` (e.g., `gh pr create --base develop` or GitHub MCP `create_pull_request` with `base: "develop"`). Never omit the base branch and never open individual feature/fix PRs directly against `main`. This is enforced automatically in `.github/workflows/ci.yml` (`Workspace invariants` fails any PR targeting `main` whose head branch is not `develop` or `release-please--*`).
  - **PR-first CI/CD & dual gate to `develop`:** Push the working branch and open a Pull Request explicitly targeting `develop` so GitHub Actions (`.github/workflows/ci.yml`) runs the full monorepo matrix (`lint`, `test`, `build`, `check:web-bundle`, `check-types`, `design-system`, `format`, `workspace-invariants`, `CodeQL`).
  - **Token-efficient local + CI split:** Run fast targeted checks locally before pushing (impacted workspace `check-types` and `test`, `pnpm verify:invariants`, `pnpm format:check`, plus `pnpm verify:design-system` when touching tokens or shared primitives), then verify all GitHub PR checks via GitHub MCP `pull_request_read` (`method: "get_check_runs"`), waiting via timer rather than tight polling. If a CI check fails and `gh` CLI is authenticated, inspect the failing job logs directly with `gh run view <run-id> --log-failed` (or reproduce that specific CI job locally).
  - **Merge authorization:** Agents may merge into `develop` ONLY when **both** local agent checks **and** all GitHub PR CI checks are passing.
  - **Never merge into `main` autonomously:** Agents MUST NOT merge any Pull Request targeting `main` (release PRs `develop` -> `main` or `release-please` PRs) without explicit user authorization — open the PR, verify CI, and wait for the user to approve/merge manually or give explicit go-ahead.
  - **Module-scoped & batched release PRs to `main`:** Individual changes always merge into `develop` first. Promote `develop` -> `main` via a dedicated release Pull Request that must pass all GitHub CI checks before merging, and MUST be merged with a **merge commit** (never squash/rebase and never deleting `develop`) to preserve shared git history between `develop` and `main`, cut either:
    - **Per module:** when a single module (e.g., Model Builder, Sheets, Auth, Campaigns) accumulates enough cohesive new code/value on `develop` to justify a release on its own; or
    - **Multi-module batch:** when individual modules have smaller changes, grouping multiple modules together into one release PR to `main`.
  - **Automated Product Versioning (`release-please`):** All workspace manifests (`package.json` files and `apps/mobile/app.json`) share one lockstep SemVer version managed by `.github/workflows/release-please.yml`, `release-please-config.json`, and `.release-please-manifest.json` on `main` (tags `vX.Y.Z`, pre-1.0 `bump-minor-pre-major: true`). When adding or removing a workspace package, keep `release-please-config.json` `extra-files` in sync. After merging a `release-please` PR into `main`, sync the release version/changelog commit back into `develop` (via a `main` -> `develop` sync PR) to keep versions aligned. To promote from `0.x.y` to `1.0.0` on first production launch, include `Release-As: 1.0.0` in a commit footer merged to `main`.

### Concurrent Change Drafts

Multiple OpenSpec changes may coexist under `openspec/changes/`. Execution order and cross-change dependencies are tracked in `docs/roadmap.md` (a `pN-` directory prefix is not required), and each `proposal.md` may carry a `Depends on:` line when applicable. **Only the change currently being applied is authoritative**; all other active changes are drafts that may still evolve. Do not implement tasks from another draft, and do not let a draft override the persistent capability specs in `openspec/specs/`.

## Review Stance

- Flag any hardcoded secrets, raw `process.env` usages, missing `OwnerGuard` checks, or unvalidated `any` types as blockers and provide immediate compliant fixes.
- Flag as blockers: any direct commit/push to `develop` or `main`, non-conforming branch names, any non-release PR targeting `main` instead of explicitly specifying `--base develop`, merging any PR into `main` without explicit user authorization, merging a PR with failing or pending CI checks, any file created under `docs/superpowers/`, duplicated domain logic across workspaces, a shared/platform-neutral concern living inside an application instead of its owning package, any unexplained addition to `scripts/duplicate-exports.baseline.json` or `scripts/duplication.baseline.json`, and any instruction or spec rule that ships without an automated check enforcing it.
