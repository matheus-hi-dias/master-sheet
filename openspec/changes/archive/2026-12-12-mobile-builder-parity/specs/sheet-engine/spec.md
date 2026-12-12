## MODIFIED Requirements

### Requirement: Structure Editing Operations Have One Implementation

Operations that mutate or derive a `TemplateStructure` — creating, renaming, moving, index-reordering, and removing tabs, sections, and fields; collecting fields and identifiers; rewiring field identifiers; computing dependency candidates; and parsing/validating raw JSON template structures (`parseTemplateStructure`) — SHALL be implemented exactly once in `@master-sheet/sheet-engine`. Applications SHALL consume those operations and SHALL NOT maintain local implementations, copies, or forks of them.

#### Scenario: An operation fix reaches both clients

- **WHEN** a defect is fixed in a structure operation, such as an identifier rewire that missed a repeater child or raw JSON template import validation
- **THEN** both the web and mobile builders exhibit the fix without any application-level edit

#### Scenario: Duplicate implementation is rejected

- **WHEN** an application module exports a structure operation that the engine already exports
- **THEN** the duplication is treated as a defect and the local module is deleted

#### Scenario: Operations remain platform-neutral

- **WHEN** the structure-editing module is inspected
- **THEN** it imports only `@master-sheet/contracts` and has no dependency on React, React Native, the DOM, or a server framework

#### Scenario: Applications keep their own editing state

- **WHEN** web and mobile manage selection, focus, or screen flow around the shared operations
- **THEN** that state remains application-local and is not required to be identical, while every structure mutation still goes through the shared operations
