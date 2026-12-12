# monorepo-toolchain Specification

## Purpose

Define the Turborepo workspace contract: which tasks each workspace implements, how shared configuration is consumed, how packages are named and scoped, and the rule that CI must not report success for work it did not perform.

## Requirements

### Requirement: Uniform Workspace Task Contract

Every application workspace SHALL implement `lint`, `check-types`, and `test` scripts. `build` SHALL be implemented by `@master-sheet/api` and `@master-sheet/web`; `@master-sheet/mobile` SHALL be exempt from `build` (EAS/Expo owns native builds) and SHALL document that exemption in its manifest or README.

#### Scenario: CI runs every required task per app

- **WHEN** `pnpm turbo run lint check-types test` executes at the repository root
- **THEN** each of `api`, `web`, and `mobile` executes all three tasks and a non-zero exit from any of them fails the run

#### Scenario: Mobile is exempt from build only

- **WHEN** the workspace task contract is verified
- **THEN** `mobile` is permitted to omit `build` and is rejected if it omits `lint`, `check-types`, or `test`

### Requirement: Fail-Closed CI Verification

CI SHALL verify the workspace task contract before executing Turborepo tasks and SHALL fail when a workspace is missing a required script, rather than silently skipping it.

#### Scenario: Missing script fails the pipeline

- **WHEN** a workspace manifest omits a required script
- **THEN** the CI quality job fails before running `turbo run` and identifies the workspace and missing script

#### Scenario: Orphan workspace directory detected

- **WHEN** a directory matches a workspace glob but contains no `package.json`
- **THEN** verification fails and names the directory

### Requirement: Shared Configuration Is Consumed

Application workspaces SHALL extend the shared TypeScript configuration from `@master-sheet/typescript-config` for settings that are common across apps. ESLint configuration SHALL come from `@master-sheet/eslint-config` unless an app has a documented framework-specific exception.

#### Scenario: App inherits shared compiler settings

- **WHEN** a shared compiler option (for example `strict` or `skipLibCheck`) changes in `@master-sheet/typescript-config`
- **THEN** every app that extends it picks up the change without editing its own `tsconfig`

#### Scenario: Difference is explicit, not duplicated

- **WHEN** an app requires framework-specific compiler options (NestJS decorators for `api`, Vite bundler mode for `web`, Expo base for `mobile`)
- **THEN** the app extends the shared config and overrides only the required options

#### Scenario: API ESLint exception is documented

- **WHEN** `api` uses a NestJS-specific ESLint configuration instead of `@master-sheet/eslint-config`
- **THEN** the reason is recorded in the workspace README or config comment and the shared package does not claim to cover it

### Requirement: Consistent Workspace Identity

All workspace packages and applications SHALL use the `@master-sheet/` scope, SHALL be marked `private: true`, and SHALL declare a `version`.

#### Scenario: Filter uses the scoped name

- **WHEN** a maintainer or CI filters a workspace
- **THEN** the command uses a `@master-sheet/*` name and no unscoped app name remains in scripts or documentation

### Requirement: No Starter Residue

The workspace SHALL NOT contain directories that match workspace globs without a manifest, packages that no application consumes, or build outputs for frameworks the repository does not use.

#### Scenario: Unused shared package removed

- **WHEN** the workspace is inspected
- **THEN** every package under `packages/` is imported by at least one application or is explicitly marked as incubating in its README

#### Scenario: Framework residue removed

- **WHEN** configuration is inspected
- **THEN** there are no Next.js ESLint exports or `.next` build outputs because the repository contains no Next.js application

### Requirement: Reproducible Generated Artifacts

Generated artifacts required for compilation, linting, type-checking, or testing, including the Prisma client, SHALL be produced as part of the Turborepo task graph rather than relying solely on a package `postinstall` hook.

#### Scenario: Fresh checkout builds without manual generation

- **WHEN** a clean checkout runs `pnpm build` with dependencies installed
- **THEN** the Prisma client is generated before `api` compiles and the build succeeds without a manual `prisma generate`

#### Scenario: Every API task generates the Prisma client

- **WHEN** `pnpm turbo run lint check-types test build --filter @master-sheet/api` runs with `src/generated` absent
- **THEN** `db:generate` runs before each task that imports the client and every task succeeds

### Requirement: Dependency Isolation

The root workspace SHALL NOT disable pnpm dependency isolation. Node linker hoisting MAY be enabled only in a workspace that requires it, with the reason documented.

#### Scenario: Phantom dependency is caught

- **WHEN** a workspace imports a package it does not declare
- **THEN** the install/build fails and the dependency must be declared explicitly

#### Scenario: Mobile keeps required hoisting

- **WHEN** Expo/Metro requires hoisted node modules
- **THEN** `apps/mobile/.npmrc` may set `node-linker=hoisted` and that exception is documented

### Requirement: Accurate Root Documentation

The root README SHALL describe the actual product, workspace map, task commands, and environment files. It SHALL NOT contain template boilerplate or references to applications that do not exist.

#### Scenario: New contributor follows the README

- **WHEN** a contributor reads the root README and runs the documented install, env, and dev commands
- **THEN** the commands match the manifests and start the documented applications

### Requirement: Single Formatting Contract

The repository SHALL define Prettier configuration at the root and SHALL apply it consistently to all TypeScript, TSX, JSON, and Markdown files through the root `format` and `format:check` scripts. CI SHALL fail when any file matched by the root Prettier glob is not formatted.

#### Scenario: Formatting is consistent across apps

- **WHEN** a contributor runs the root format command
- **THEN** files in every app and package are formatted according to the same root configuration and no app-local Prettier config overrides it

#### Scenario: CI blocks unformatted files

- **WHEN** a pull request contains an unformatted TypeScript, TSX, JSON, or Markdown file
- **THEN** the `Format / prettier` CI job fails

### Requirement: Enforced Runtime Range

The root manifest SHALL declare a Node.js engine range compatible with the frontend and mobile toolchain (`^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`), CI SHALL provision a matching LTS runtime (Node 22+), and the root `.npmrc` SHALL enforce it during installation.

#### Scenario: Unsupported Node version fails installation

- **WHEN** `pnpm install` runs on a Node.js version outside `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`
- **THEN** installation fails before dependencies are installed

### Requirement: Agent Instruction Layer Is Authoritative

The repository SHALL have exactly one authoritative description of the workspace package map, and it SHALL be `README.md § Workspace conventions`. Agent-facing documents — the root `AGENTS.md`, each application `AGENTS.md`, and the `context` block of `openspec/config.yaml` — SHALL reference that description instead of restating it, or, where a document must name a package, SHALL name the same set that exists on disk. Every individual package mention in these documents and in `README.md` SHALL name a workspace that exists, the repository SHALL reject any parallel `docs/superpowers/` artifact directory, and the consistency check SHALL fail rather than pass when it finds nothing to check.

#### Scenario: Agent context does not contradict the filesystem

- **WHEN** an agent reads `openspec/config.yaml` before proposing a change
- **THEN** the context names no package set of its own and points to the authoritative map, so it cannot describe a workspace that no longer exists

#### Scenario: Stale inventory is rejected

- **WHEN** any agent-facing document enumerates one or more `packages/<name>` entries as a list or as rows of a markdown table
- **THEN** that enumeration matches the set of directories under `packages/` exactly, unless it is explicitly marked as a subset, and `pnpm verify:instructions` fails otherwise

#### Scenario: Single mention of a missing package is rejected

- **WHEN** an instruction document or `README.md` mentions `packages/<name>` or `@master-sheet/<name>` inline, in a table, or on a single line, and no such workspace exists
- **THEN** `pnpm verify:instructions` fails and names the file and the unknown package

#### Scenario: Parallel Superpowers artifact directory is rejected

- **WHEN** a `docs/superpowers/` directory exists in the repository
- **THEN** `pnpm verify:instructions` fails and directs contributors to keep roadmaps in `docs/roadmap.md` and specs/plans in OpenSpec

#### Scenario: Vacuous pass is impossible

- **WHEN** the instruction check finds zero package enumerations, or finds no complete package inventory in `README.md`
- **THEN** it fails instead of reporting success

#### Scenario: A package change updates every mention

- **WHEN** a change adds, removes, or renames a workspace package
- **THEN** the same change updates every document that names it and the instruction consistency check passes before the change is archived

### Requirement: Placement Decision Is Recorded Before Implementation

Every change proposal SHALL contain a **Workspace Impact** section that answers, explicitly, whether the change introduces a domain rule, field or schema metadata, a visual token, a shared primitive, a transport concern, or a cross-platform helper, and names the workspace that owns each such concern. A proposal that introduces one of these concerns without naming an owner SHALL be treated as incomplete.

#### Scenario: Proposal names the owning workspace

- **WHEN** a proposal introduces logic that is platform-neutral and needed by more than one workspace
- **THEN** the Workspace Impact section names the owning package under `packages/` and the proposal is not apply-ready until it does

#### Scenario: Proposal declares the absence of shared concerns

- **WHEN** a proposal introduces no shared concern
- **THEN** the Workspace Impact section says so explicitly rather than omitting the section

#### Scenario: The second copy stops the work

- **WHEN** an implementation would create the second copy of a platform-neutral concern
- **THEN** implementation stops, the concern moves to its owning workspace first, and both consumers import the shared implementation

### Requirement: Workspace Rules Ship With Their Enforcement

A change that introduces a workspace rule SHALL include the automated check that enforces that rule, in the same change. A rule that exists only as prose in a specification or an agent instruction SHALL be treated as unenforced.

#### Scenario: New rule arrives with its check

- **WHEN** a change adds a rule about where code may live, how a package is consumed, or what a workspace must implement
- **THEN** the same change adds or extends a script under `scripts/` and a CI step that fails when the rule is violated

#### Scenario: Prose-only rule is a defect

- **WHEN** a rule is found in `openspec/specs/` or `AGENTS.md` with no corresponding automated check
- **THEN** the missing check is recorded as a gap to be closed by the next change that touches that rule

### Requirement: Shared Package Set Is Derived From The Workspace

The set of shared workspace packages SHALL be derived from the directories present under `packages/`, not from a hand-maintained list. A package that ships runtime source SHALL be automatically subject to the shared-package rules. Packages that exist only to provide configuration SHALL be classified explicitly and documented; the classification list SHALL NOT be used to enumerate runtime packages.

#### Scenario: A new package inherits the rules without an edit

- **WHEN** a new runtime package is added under `packages/`
- **THEN** the boundary, platform-import, and task-contract checks apply to it in the same run, with no change to any check script

#### Scenario: Unknown package fails closed

- **WHEN** a runtime package has no declared allowed-dependency entry
- **THEN** verification fails and names the package, requiring the author to declare its allowed dependencies rather than silently granting an empty allowlist

#### Scenario: Config-only packages are classified, not enumerated as runtime

- **WHEN** a package exists only to export shared ESLint or TypeScript configuration
- **THEN** it is listed in a documented configuration-only classification and is exempt from runtime task and platform-import rules

### Requirement: Cross-Application Duplication Is Detected

The workspace SHALL detect duplicate implementations across applications rather than relying on periodic audits. The detection SHALL cover at least: the same exported symbol name declared in two applications, and file-level copy-paste above a declared threshold. Detected duplication SHALL fail the pipeline unless it is recorded in a committed baseline with a stated reason. Copy-paste baseline entries SHALL be identified individually, so that replacing one clone with another cannot pass unnoticed.

#### Scenario: A new duplicated module fails CI

- **WHEN** an application introduces a module that exports a symbol another application already exports
- **THEN** the duplication check fails, names both locations, and the pipeline blocks until the module is moved to a shared package or the duplication is baselined with a reason

#### Scenario: A new copy-paste clone fails CI even if another was removed

- **WHEN** a clone that is not in the committed baseline is detected, regardless of the total clone count
- **THEN** the copy-paste check fails and names the clone's files

#### Scenario: Deliberate duplication is recorded, not hidden

- **WHEN** duplication is accepted on purpose, such as an application-local editing hook that differs by screen flow
- **THEN** it appears in the committed baseline with a non-empty reason and the baseline size is asserted so it cannot grow unnoticed

#### Scenario: Removing duplication shrinks the baseline

- **WHEN** a baselined duplication is eliminated
- **THEN** the check fails until the corresponding baseline entry is removed, and the asserted baseline size decreases in the same change

### Requirement: Cross-Platform Coverage Is Verified Against Shared Codes

Behaviour that must exist on both frontends SHALL be verified by asserting, in each application, exhaustive coverage of the shared code lists — rather than by importing one application from another or by manual review.

#### Scenario: A new field type is handled on both platforms

- **WHEN** a field type is added to the shared field-type codes
- **THEN** the coverage test in each application fails until that platform handles the new code, without either application importing the other

#### Scenario: Display catalogs are exhaustive

- **WHEN** a message catalog is added for a shared code list
- **THEN** a test asserts the catalog covers every code in the list and fails when a code has no entry

### Requirement: Application Boundary Checks Cover Every Source File

The application import-boundary check SHALL scan every source file of every application regardless of the application's directory layout, excluding only dependency, build-output, generated, and native-project directories. An application for which the check finds no source files SHALL fail verification.

#### Scenario: App without a src directory is scanned

- **WHEN** an application keeps its code in directories such as `app/`, `components/`, and `lib/` rather than `src/`
- **THEN** an import from another application in any of those files fails `pnpm verify:workspace`

#### Scenario: Empty scan fails

- **WHEN** the boundary check finds zero source files for an application
- **THEN** verification fails and names the application
