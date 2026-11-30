# web-sheet-editor Specification

## Purpose

Defines the Web character sheet dashboard (`FichasPage`), template-to-sheet instantiation from `TemplateDetailDrawer`, and the `/sheets/:id` dynamic sheet editor with debounced autosave, optimistic UI rollback, and quick-roll dice overlay.

## Requirements

### Requirement: Web Character Sheet Dashboard (`FichasPage`)

The Web `/fichas` route SHALL fetch the current user's sheets via `apiClient.sheets.list` using React Query, supporting debounced character search, pagination, and loading/error/empty states. Each character card MUST display `character`, template name/system metadata, and `updatedAt`, and provide quick actions to open (`/sheets/:id`), duplicate (`apiClient.sheets.create`), and delete (`apiClient.sheets.remove` with optimistic removal and rollback on error).

#### Scenario: Listing and duplicating a character sheet

- **WHEN** an authenticated user opens `/fichas` and clicks Duplicate on a sheet card
- **THEN** the dashboard calls `apiClient.sheets.create` with a copied `character` name, `templateId`, and `data`, and refreshes the sheet list

#### Scenario: Deleting a sheet rolls back on error

- **WHEN** a user confirms sheet deletion and `apiClient.sheets.remove` fails
- **THEN** the removed sheet card is restored in the React Query cache and an error toast is displayed

### Requirement: Web Template-to-Sheet Instantiation

`TemplateDetailDrawer` SHALL allow authenticated users to instantiate a new sheet from the viewed template via `apiClient.sheets.create` and navigate directly to `/sheets/:id`.

#### Scenario: Creating a sheet from TemplateDetailDrawer

- **WHEN** a user clicks the Create Sheet button in `TemplateDetailDrawer`
- **THEN** `apiClient.sheets.create` is called and the browser navigates to `/sheets/${created.id}`

### Requirement: Web Dynamic Sheet Editor (`/sheets/:id`)

The Web `/sheets/:id` protected route SHALL load the sheet via `apiClient.sheets.detail(id)`, render `DynamicFormMapper` from `sheet.template.structure`, support editing the character name, validate edits with `validateSheetData`, auto-save partial updates with debouncing via `apiClient.sheets.update`, apply optimistic React Query updates, and automatically roll back to the last server-confirmed state if the save request fails.

#### Scenario: Debounced autosave updates sheet data

- **WHEN** a user edits a field inside `/sheets/:id` and edits settle
- **THEN** `SheetEditorPage` validates with `validateSheetData` and dispatches a single debounced `apiClient.sheets.update(id, { data })` call without blocking input

#### Scenario: Failed save rolls back optimistic state

- **WHEN** `apiClient.sheets.update` rejects with an error
- **THEN** the editor restores the previous server-confirmed sheet data, displays an error status/toast, and does not leave unconfirmed edits active as saved

### Requirement: Web Quick-Roll Dice Overlay

`/sheets/:id` SHALL provide a Quick Roll `<DiceOverlay>` modal listing numeric and formula attributes from the active sheet so the user can roll `1d20 + modifier` directly from the editor.

#### Scenario: Rolling an attribute in the Web Sheet Editor

- **WHEN** a user opens Quick Roll on `/sheets/:id` and selects an attribute
- **THEN** `<DiceOverlay>` displays the rolled `1d20`, attribute modifier, and total result
