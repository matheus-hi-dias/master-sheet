## ADDED Requirements

### Requirement: Typed Sheet Persistence Integration

The mobile application SHALL use `apiClient.sheets` (`list`, `create`, `detail`, `update`) instead of raw `apiClient.request('/sheets...')` calls and `SHEETS_ENABLED` gating, and SHALL consume canonical `character` and `updatedAt` fields from `@master-sheet/contracts`.

#### Scenario: Mobile sheets tab lists persisted user sheets

- **WHEN** an authenticated user opens the Sheets tab in `apps/mobile`
- **THEN** the screen fetches sheets via `apiClient.sheets.list()` and renders each sheet's `character` name and `template.name`

#### Scenario: Mobile template gallery instantiates a real sheet

- **WHEN** a user creates a sheet from a template in `apps/mobile`
- **THEN** the app calls `apiClient.sheets.create({ templateId, character, data: {} })` and navigates to `/sheets/${data.id}` without mock gating

#### Scenario: Mobile sheet detail loads and auto-saves via typed client

- **WHEN** a user opens and edits a sheet in `apps/mobile/app/sheets/[id].tsx`
- **THEN** the screen loads via `apiClient.sheets.detail(id)` and auto-saves partial updates via `apiClient.sheets.update(id, { data })`
