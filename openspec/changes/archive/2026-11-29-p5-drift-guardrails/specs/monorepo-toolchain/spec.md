## ADDED Requirements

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

The workspace SHALL detect duplicate implementations across applications rather than relying on periodic audits. The detection SHALL cover at least: the same exported symbol name declared in two applications, and file-level copy-paste above a declared threshold. Detected duplication SHALL fail the pipeline unless it is recorded in a committed baseline with a stated reason.

#### Scenario: A new duplicated module fails CI

- **WHEN** an application introduces a module that exports a symbol another application already exports
- **THEN** the duplication check fails, names both locations, and the pipeline blocks until the module is moved to a shared package or the duplication is baselined with a reason

#### Scenario: Deliberate duplication is recorded, not hidden

- **WHEN** duplication is accepted on purpose, such as an application-local editing hook that differs by screen flow
- **THEN** it appears in the committed baseline with a reason and the baseline size is asserted so it cannot grow unnoticed

#### Scenario: Removing duplication shrinks the baseline

- **WHEN** a baselined duplication is eliminated
- **THEN** the corresponding baseline entry is removed in the same change and the asserted baseline size decreases

### Requirement: Cross-Platform Coverage Is Verified Against Shared Codes

Behaviour that must exist on both frontends SHALL be verified by asserting, in each application, exhaustive coverage of the shared code lists — rather than by importing one application from another or by manual review.

#### Scenario: A new field type is handled on both platforms

- **WHEN** a field type is added to the shared field-type codes
- **THEN** the coverage test in each application fails until that platform handles the new code, without either application importing the other

#### Scenario: Display catalogs are exhaustive

- **WHEN** a message catalog is added for a shared code list
- **THEN** a test asserts the catalog covers every code in the list and fails when a code has no entry
