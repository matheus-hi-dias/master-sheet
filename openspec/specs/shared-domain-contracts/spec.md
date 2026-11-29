# shared-domain-contracts Specification

## Purpose

Defines the canonical, platform-neutral domain packages shared by the API, web, and mobile apps: the single source of truth for template, sheet, tag, and envelope schemas, their runtime validation and normalized issues, canonical field defaults and coercion helpers, and the enforced workspace dependency direction.

## Requirements

### Requirement: Single Source of Truth for Domain Schemas

Template structure definitions, sheet data payloads, tag shapes, shared enums (systems and field types), and API request/response envelopes SHALL be defined exactly once in a shared workspace package. Applications SHALL NOT declare parallel interfaces, types, or validators for the same domain shapes.

#### Scenario: Duplicate type definition is rejected

- **WHEN** an application declares a local interface for a template field, sheet payload, or tag shape that already exists in the shared contracts package
- **THEN** the duplication is treated as a defect and removed in favor of the shared type

#### Scenario: One change propagates everywhere

- **WHEN** a new field type is added to the shared template schema
- **THEN** the API, web, and mobile typechecks fail until each consumer handles the new variant, with no parallel schema edits required

### Requirement: Runtime Validation Parity

The same schema definitions SHALL validate data on the server and on both frontends. Clients SHALL NOT implement alternative structural validation rules for template or sheet payloads.

#### Scenario: Server and client agree on a valid payload

- **WHEN** a payload passes shared validation in the web or mobile client and is submitted
- **THEN** the API accepts it without a structural validation error

#### Scenario: Server and client agree on an invalid payload

- **WHEN** a payload fails shared validation in a client
- **THEN** submitting the same payload directly to the API also fails with HTTP 400 and reports the same issue codes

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

### Requirement: Canonical Field Defaults and Coercion

Default values for each field type, structure-level default value construction, and value coercion helpers SHALL be defined once in the shared contracts package and consumed by every frontend. Applications SHALL NOT maintain local copies of default-construction or coercion logic.

#### Scenario: New sheet starts from the same defaults on both clients

- **WHEN** a sheet is created from a template in the web app and in the mobile app
- **THEN** both produce identical initial values for every field type, including `number`, `dots`, `checkbox`, `select`, `formula`, and `repeater`

#### Scenario: Existing values are preserved when seeding defaults

- **WHEN** default values are built with a seed containing an existing sheet value for a field
- **THEN** the seed value is used instead of the field default

#### Scenario: Coercion is identical across clients

- **WHEN** a raw JSON value (for example `null`, a numeric string, or a boolean) is coerced for rendering or formula input
- **THEN** web and mobile produce the same coerced value using the shared helper

### Requirement: Platform-Neutral Consumability

Shared packages SHALL NOT import DOM APIs, Node-specific modules, React Native modules, or server framework packages. They SHALL be consumable by the NestJS API, the Vite web app, and the Expo/Metro mobile app.

#### Scenario: Forbidden platform import fails CI

- **WHEN** a shared package imports `node:*`, `fs`, `path`, `window`, `document`, `react-native`, or `@nestjs/*`
- **THEN** the workspace boundary check fails the pipeline before merge

#### Scenario: Same package builds in all three consumers

- **WHEN** the API, web, and mobile apps build after consuming the shared package
- **THEN** all three resolve the package through declared workspace dependencies without aliases or consumer-specific transpilation requirements

### Requirement: Enforced Dependency Direction

Applications SHALL depend on shared packages, shared packages SHALL depend only on other shared packages, and no application SHALL import from another application. The shared contracts package SHALL NOT depend on the formula engine package.

#### Scenario: Cross-app import is rejected

- **WHEN** code in `apps/web` imports a module from `apps/mobile` or `apps/api`
- **THEN** the boundary check fails and the shared package is used instead

#### Scenario: Contracts remain leaf-level

- **WHEN** `@master-sheet/contracts` is inspected
- **THEN** it has no dependency on `@master-sheet/sheet-engine` or on any application workspace

### Requirement: Typed API Envelopes

Request and response envelopes for template, sheet, tag, and auth endpoints SHALL be typed from the shared contracts package so clients consume the same wire contract the API produces.

#### Scenario: Response shape change breaks clients at compile time

- **WHEN** an API response envelope field is renamed or removed in the shared contract
- **THEN** web and mobile typechecks fail at the affected call sites instead of failing at runtime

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
