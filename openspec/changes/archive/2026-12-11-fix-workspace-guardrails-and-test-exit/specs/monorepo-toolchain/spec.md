## MODIFIED Requirements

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
