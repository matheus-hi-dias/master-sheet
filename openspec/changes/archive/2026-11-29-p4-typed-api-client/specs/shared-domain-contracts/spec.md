## ADDED Requirements

### Requirement: Typed Transport Layer Is Shared

The HTTP transport — request construction, the endpoint catalog, query-parameter building, credential attachment, and error normalization — SHALL be implemented exactly once in a shared workspace package consumed by both frontends. Applications SHALL NOT maintain their own request helpers, their own endpoint wrappers for the same routes, or their own error normalization.

#### Scenario: One endpoint catalog

- **WHEN** a route is called from web and from mobile
- **THEN** both call the same catalog entry with the same parameter type, and the two clients cannot disagree about which filters a route accepts

#### Scenario: Parameter parity is structural

- **WHEN** a list endpoint gains a filter
- **THEN** adding it to the shared parameter type makes it available to both clients, and no per-platform parameter type exists to update separately

#### Scenario: Errors normalize once

- **WHEN** the API returns a non-success response
- **THEN** the shared transport converts it into one error shape carrying the status, the message, and the structured issue codes, and each client renders messages from those codes

#### Scenario: The transport stays platform-neutral

- **WHEN** the shared transport package is inspected
- **THEN** it imports only the shared contracts package, and all platform-specific behaviour arrives through an injected provider

#### Scenario: Application transport modules are removed

- **WHEN** the workspace is inspected for HTTP request helpers
- **THEN** no application declares its own base URL normalization, bearer-header logic, or response-error mapping
