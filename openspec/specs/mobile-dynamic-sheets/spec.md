# mobile-dynamic-sheets Specification

## Purpose

Defines the mobile dynamic sheet renderer, tab navigation, and contextual dice roller driven by a template's DSL structure.

## Requirements

### Requirement: Dynamic Mobile Sheet Form Rendering

The mobile application SHALL render character sheets dynamically according to the template's structured tabs and field definitions, replacing static hardcoded D&D attributes.

#### Scenario: Rendering Non-D&D Template Tabs

- **WHEN** a user opens a character sheet based on a Vampire V5 or custom template
- **THEN** the mobile app renders the specific tabs defined in the template (e.g., Disciplines, Blood Tracks) with touchable dot trackers and steppers

#### Scenario: Dynamic Field Value Modification

- **WHEN** a user interacts with a stepper or dot counter on the mobile sheet
- **THEN** the local state updates optimistically and triggers auto-save mutation to the backend

### Requirement: Contextual Attribute Dice Roller

The mobile application SHALL provide a floating action button (FAB) dice roller that dynamically extracts numeric attributes from the active sheet structure, allowing quick roll selections with appropriate modifiers.

#### Scenario: Quick Roll Selection

- **WHEN** the user taps the FAB dice roller
- **THEN** a contextual modal presents the list of attributes from the active sheet for the user to roll against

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

### Requirement: Mobile Private Sheet Tag Management and Filtering

The mobile application SHALL display private sheet tags and provide a dedicated `SheetTagsModal` on `apps/mobile/app/sheets/[id].tsx` for adding/removing tags via `apiClient.sheets.update`, as well as private tag filter chips on `apps/mobile/app/(tabs)/index.tsx` backed by `apiClient.tags.list({ scope: 'sheet' })` and `apiClient.sheets.list({ tags })`.

#### Scenario: Mobile sheets list filters by private tag chip

- **WHEN** a user selects a private tag chip on the Mobile Sheets tab
- **THEN** the list queries `apiClient.sheets.list({ tags: [selectedTag] })` and displays only matching sheets
