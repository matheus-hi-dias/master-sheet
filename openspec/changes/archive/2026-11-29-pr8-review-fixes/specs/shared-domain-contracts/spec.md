## MODIFIED Requirements

### Requirement: Normalized Validation Issues

Shared validation SHALL return a structured result containing stable machine-readable issue codes and a path to the offending field, so each client can render its own user-facing message. API validation failures SHALL carry only codes from the shared wire code set — the shared issue codes plus the shared password-rule codes. A constraint without a dedicated shared code SHALL be reported as `INVALID_VALUE`, and an unexpected property SHALL be reported as `UNKNOWN_PROPERTY`.

#### Scenario: Issue identifies the field and rule

- **WHEN** a sheet value violates a constraint (for example a number outside its declared range)
- **THEN** the validation result includes the field path, a stable code, and enough context for the client to display a localized message

#### Scenario: Unrecognized constraint is reported as INVALID_VALUE

- **WHEN** a request DTO fails a validation constraint that has no dedicated shared code (for example an invalid e-mail format)
- **THEN** the API response issue carries the code `INVALID_VALUE` and the offending property path, never the validator's internal constraint name

#### Scenario: Unexpected property is reported as UNKNOWN_PROPERTY

- **WHEN** a request body contains a property that is not part of the DTO
- **THEN** the API response issue carries the code `UNKNOWN_PROPERTY` and the property path

### Requirement: Password Policy Is Defined Once

The password policy — minimum length and required character classes — SHALL be defined exactly once in `@master-sheet/contracts` as a schema plus stable rule codes. The API DTO, the web registration form, and the mobile registration form SHALL all consume that definition. Applications SHALL NOT maintain independent password rules or independent user-facing password messages. Password-rule codes returned by the API SHALL reach the client unchanged through the shared transport.

#### Scenario: All three consumers agree on a weak password

- **WHEN** a password satisfies the shared policy in the web or mobile client and is submitted
- **THEN** the API accepts it without a password validation error

#### Scenario: All three consumers agree on a rejected password

- **WHEN** a password violates a rule of the shared policy
- **THEN** the API rejects it and the client has already rejected it using the same rule code, so the user sees the same requirement on both sides

#### Scenario: Password messages are localized per application

- **WHEN** a rule code is rendered for a user
- **THEN** each application resolves the code against its own message catalog, and the API response contains the stable code rather than a single hardcoded-language message

#### Scenario: API password codes survive transport

- **WHEN** the API rejects a password with one or more rule codes
- **THEN** the shared transport's normalized error carries exactly those rule codes, and the login and registration screens on web and mobile render the localized password message for each

### Requirement: Template Structure Import Uses Shared Validation

Parsing and validating a pasted or uploaded template structure SHALL use the shared template schema and shared structural validation from `@master-sheet/sheet-engine`. Applications SHALL NOT implement an alternative structural validator for the import path, and SHALL NOT declare a local list of accepted field types or a local nesting limit for it. Rejections SHALL show the offending path, formatted by a shared helper.

#### Scenario: Import accepts what the API accepts

- **WHEN** a user imports a template structure document in the web builder
- **THEN** the document passes client validation only if the same document would pass API structural validation

#### Scenario: Import rejects with shared issue codes

- **WHEN** an imported document is structurally invalid
- **THEN** the rejection is expressed with the shared issue codes and field paths, and the client renders its own message for each code prefixed by the issue path formatted with the shared `formatIssuePath` helper

#### Scenario: Local validator is removed

- **WHEN** the workspace is inspected for template structural validation outside the shared packages
- **THEN** no application module declares its own structural rules, accepted-type list, or nesting limit

### Requirement: Typed Transport Layer Is Shared

The HTTP transport — request construction, the endpoint catalog, query-parameter building, credential attachment, error normalization, refresh de-duplication, and session-change notification primitives — SHALL be implemented exactly once in a shared workspace package consumed by both frontends. Applications SHALL NOT maintain their own request helpers, their own endpoint wrappers for the same routes, their own error normalization, or their own refresh mutex and listener plumbing.

#### Scenario: One endpoint catalog

- **WHEN** a route is called from web and from mobile
- **THEN** both call the same catalog entry with the same parameter type, and the two clients cannot disagree about which filters a route accepts

#### Scenario: Parameter parity is structural

- **WHEN** a list endpoint gains a filter
- **THEN** adding it to the shared parameter type makes it available to both clients, and no per-platform parameter type exists to update separately

#### Scenario: Errors normalize once

- **WHEN** the API returns a non-success response
- **THEN** the shared transport converts it into one error shape carrying the status, the message, and the structured codes from the shared wire code set, mapping any unrecognized code to `INVALID_VALUE` rather than dropping it, and each client renders messages from those codes

#### Scenario: The transport stays platform-neutral

- **WHEN** the shared transport package is inspected
- **THEN** it imports only the shared contracts package, and all platform-specific behaviour arrives through an injected provider

#### Scenario: Application transport modules are removed

- **WHEN** the workspace is inspected for HTTP request helpers
- **THEN** no application declares its own base URL normalization, bearer-header logic, response-error mapping, in-flight refresh mutex, or session listener set

#### Scenario: Base URL normalization is linear

- **WHEN** a base URL with an arbitrarily long run of trailing slashes is normalized
- **THEN** the trailing slashes are removed in linear time, without a backtracking regular expression
