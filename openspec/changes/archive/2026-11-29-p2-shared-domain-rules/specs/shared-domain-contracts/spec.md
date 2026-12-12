## ADDED Requirements

### Requirement: Domain Metadata Has A Single Owner

Field-type metadata — the supported type list, the subset that accepts numeric values, the display codes, and the limits that govern a field — SHALL be defined exactly once in `@master-sheet/contracts`. Applications SHALL NOT declare parallel type lists, numeric-type subsets, or display maps for field types.

#### Scenario: Numeric type subset is imported, not re-declared

- **WHEN** web or mobile needs to know whether a field type accepts a numeric value
- **THEN** it imports the shared subset from `@master-sheet/contracts` and declares no local copy

#### Scenario: A new field type reaches every consumer

- **WHEN** a field type is added to the shared type list
- **THEN** the API, web, and mobile typechecks fail at every place that must handle the new variant, including display-code resolution, with no parallel list to update

#### Scenario: Display codes carry no locale

- **WHEN** a field type is presented to a user
- **THEN** the application resolves a stable code from `@master-sheet/contracts` against its own message catalog and the contracts package contains no user-facing translated string for that type

### Requirement: Password Policy Is Defined Once

The password policy — minimum length and required character classes — SHALL be defined exactly once in `@master-sheet/contracts` as a schema plus stable rule codes. The API DTO, the web registration form, and the mobile registration form SHALL all consume that definition. Applications SHALL NOT maintain independent password rules or independent user-facing password messages.

#### Scenario: All three consumers agree on a weak password

- **WHEN** a password satisfies the shared policy in the web or mobile client and is submitted
- **THEN** the API accepts it without a password validation error

#### Scenario: All three consumers agree on a rejected password

- **WHEN** a password violates a rule of the shared policy
- **THEN** the API rejects it and the client has already rejected it using the same rule code, so the user sees the same requirement on both sides

#### Scenario: Password messages are localized per application

- **WHEN** a rule code is rendered for a user
- **THEN** each application resolves the code against its own message catalog, and the API response contains the stable code rather than a single hardcoded-language message

### Requirement: User-Facing Messages Resolve From Stable Codes

Every validation issue or rule that can reach a user SHALL be identified by a stable machine-readable code defined in `@master-sheet/contracts`. Applications SHALL render messages by resolving codes against an app-local catalog. Applications SHALL NOT branch on message text, and the contracts package SHALL NOT embed presentation strings.

#### Scenario: Issue code drives the message

- **WHEN** a validation result carries an issue code
- **THEN** the client resolves a display message from its catalog by that code and the offending field path, without matching on the message string

#### Scenario: Missing translation is visible, not silent

- **WHEN** a code has no entry in the application catalog
- **THEN** the application falls back to the code itself so the gap is observable in development rather than rendering an unrelated or empty message

### Requirement: Template Summary Helpers Are Domain Functions

Derived read-only information about a template structure — total field count, per-tab label samples, and equivalent projections — SHALL be implemented once in `@master-sheet/contracts` as pure functions over `TemplateStructure`. Applications SHALL NOT implement these projections locally and SHALL NOT host them inside transport modules.

#### Scenario: Both clients report the same field count

- **WHEN** web and mobile render a summary of the same template
- **THEN** both obtain the total field count and label samples from the shared helpers and display identical values

#### Scenario: Transport modules stay transport-only

- **WHEN** an application's API client module is inspected
- **THEN** it contains endpoint calls and payload handling only, with no structural projections over template data
