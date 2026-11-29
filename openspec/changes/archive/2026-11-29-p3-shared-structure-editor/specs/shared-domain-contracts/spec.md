## ADDED Requirements

### Requirement: Template Structure Import Uses Shared Validation

Parsing and validating a pasted or uploaded template structure SHALL use the shared template schema and shared structural validation from `@master-sheet/sheet-engine`. Applications SHALL NOT implement an alternative structural validator for the import path, and SHALL NOT declare a local list of accepted field types or a local nesting limit for it.

#### Scenario: Import accepts what the API accepts

- **WHEN** a user imports a template structure document in the web builder
- **THEN** the document passes client validation only if the same document would pass API structural validation

#### Scenario: Import rejects with shared issue codes

- **WHEN** an imported document is structurally invalid
- **THEN** the rejection is expressed with the shared issue codes and field paths, and the client renders its own message for each code

#### Scenario: Local validator is removed

- **WHEN** the workspace is inspected for template structural validation outside the shared packages
- **THEN** no application module declares its own structural rules, accepted-type list, or nesting limit
