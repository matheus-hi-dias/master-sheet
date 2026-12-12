## MODIFIED Requirements

### Requirement: Agent Instruction Layer Is Authoritative

The repository SHALL have exactly one authoritative description of the workspace package map, and it SHALL be `README.md § Workspace conventions`. Agent-facing documents — the root `AGENTS.md`, each application `AGENTS.md`, and the `context` block of `openspec/config.yaml` — SHALL reference that description instead of restating it, or, where a document must name a package, SHALL name the same set that exists on disk. Every individual package mention in these documents and in `README.md` SHALL name a workspace that exists, and the consistency check SHALL fail rather than pass when it finds nothing to check.

#### Scenario: Agent context does not contradict the filesystem

- **WHEN** an agent reads `openspec/config.yaml` before proposing a change
- **THEN** the context names no package set of its own and points to the authoritative map, so it cannot describe a workspace that no longer exists

#### Scenario: Stale inventory is rejected

- **WHEN** any agent-facing document enumerates one or more `packages/<name>` entries as a list or as rows of a markdown table
- **THEN** that enumeration matches the set of directories under `packages/` exactly, unless it is explicitly marked as a subset, and `pnpm verify:instructions` fails otherwise

#### Scenario: Single mention of a missing package is rejected

- **WHEN** an instruction document or `README.md` mentions `packages/<name>` or `@master-sheet/<name>` inline, in a table, or on a single line, and no such workspace exists
- **THEN** `pnpm verify:instructions` fails and names the file and the unknown package

#### Scenario: Vacuous pass is impossible

- **WHEN** the instruction check finds zero package enumerations, or finds no complete package inventory in `README.md`
- **THEN** it fails instead of reporting success

#### Scenario: A package change updates every mention

- **WHEN** a change adds, removes, or renames a workspace package
- **THEN** the same change updates every document that names it and the instruction consistency check passes before the change is archived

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

## ADDED Requirements

### Requirement: Application Boundary Checks Cover Every Source File

The application import-boundary check SHALL scan every source file of every application regardless of the application's directory layout, excluding only dependency, build-output, generated, and native-project directories. An application for which the check finds no source files SHALL fail verification.

#### Scenario: App without a src directory is scanned

- **WHEN** an application keeps its code in directories such as `app/`, `components/`, and `lib/` rather than `src/`
- **THEN** an import from another application in any of those files fails `pnpm verify:workspace`

#### Scenario: Empty scan fails

- **WHEN** the boundary check finds zero source files for an application
- **THEN** verification fails and names the application
