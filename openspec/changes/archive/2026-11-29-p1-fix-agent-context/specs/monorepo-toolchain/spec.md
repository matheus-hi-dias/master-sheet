## ADDED Requirements

### Requirement: Agent Instruction Layer Is Authoritative

The repository SHALL have exactly one authoritative description of the workspace package map, and it SHALL be `README.md § Workspace conventions`. Agent-facing documents — the root `AGENTS.md`, each application `AGENTS.md`, and the `context` block of `openspec/config.yaml` — SHALL reference that description instead of restating it, or, where a document must name a package, SHALL name the same set that exists on disk.

#### Scenario: Agent context does not contradict the filesystem

- **WHEN** an agent reads `openspec/config.yaml` before proposing a change
- **THEN** the context names no package set of its own and points to the authoritative map, so it cannot describe a workspace that no longer exists

#### Scenario: Stale inventory is rejected

- **WHEN** any agent-facing document enumerates one or more `packages/<name>` entries
- **THEN** that enumeration matches the set of directories under `packages/` exactly, and `pnpm verify:instructions` fails otherwise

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
