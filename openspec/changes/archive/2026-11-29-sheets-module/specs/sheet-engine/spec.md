## MODIFIED Requirements

### Requirement: Calculated Fields (Read-Time Computation)

Formula-based attributes defined by the template MUST be computed by the backend and included in a dedicated `computed: Record<string, number | null>` property on the response DTO without being merged into or persisted as static values in `Sheet.data`.

#### Scenario: Formula value is returned in `computed` and not stored in `data`

- **WHEN** a sheet is created, retrieved, or updated and its template declares a formula field
- **THEN** the response DTO includes the evaluated result (or `null` if evaluation fails) under `computed[fieldId]`, and no static value for that formula field is persisted in or returned inside `Sheet.data`
