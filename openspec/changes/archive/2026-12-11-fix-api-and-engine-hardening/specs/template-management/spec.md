## ADDED Requirements

### Requirement: Non-Empty Template Name Validation

`CreateTemplateDto` SHALL trim `name` and reject empty or whitespace-only names with HTTP `400 Bad Request` on template creation.

#### Scenario: Rejecting whitespace-only template name

- **WHEN** an authenticated user sends `POST /templates` with `name: "   "`
- **THEN** DTO validation rejects the request with HTTP `400` before reaching persistence
