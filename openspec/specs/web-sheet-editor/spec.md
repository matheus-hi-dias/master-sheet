# web-sheet-editor Specification

## Purpose

Defines the Web character sheet dashboard (`FichasPage`), template-to-sheet instantiation from `TemplateDetailDrawer`, and the `/sheets/:id` dynamic sheet editor with debounced autosave, optimistic UI rollback, and quick-roll dice overlay.

## Requirements

### Requirement: Web Character Sheet Dashboard (`FichasPage`)

The Web `/fichas` route SHALL fetch the current user's sheets via `apiClient.sheets.list` using React Query, supporting debounced character search, pagination (clamping out-of-range pages after deletion without hiding controls when `page > 1`), isolated card stacking contexts (`isolate`) beneath the filter bar (`z-20`), and loading/error/empty states. Each character card MUST display `character`, template name/system metadata, and `updatedAt`, and provide quick actions to open (`/sheets/:id`), duplicate (`apiClient.sheets.create`), and delete (`apiClient.sheets.remove` with optimistic removal and rollback on error).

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

The Web `/sheets/:id` protected route SHALL load the sheet via `apiClient.sheets.detail(id)`, render `DynamicFormMapper` from `sheet.template.structure` with responsive column grids and wrapping `DotTracker` controls, bind `repeater` fields as controlled RHF `Controller` inputs without phantom rows or update loops, avoid wrapping button-containing fields (`dots`, `repeater`, `formula`) in `<label>`, support editing the character name and negative/empty repeater numbers, validate edits with `validateSheetData`, immediately display `'Salvando…'` while debounced saves are pending, flush pending saves on unmount or sheet-ID switch, isolate state and mutation callbacks per sheet `:id`, apply optimistic React Query updates, and automatically roll back to the last server-confirmed state if the save request fails.

#### Scenario: Debounced autosave updates sheet data and flushes on navigation

- **WHEN** a user edits a field inside `/sheets/:id` and edits settle
- **THEN** `saveStatus` immediately reports `'Salvando…'`, `SheetEditorPage` validates with `validateSheetData` and dispatches a single debounced `apiClient.sheets.update(id, { data })` call without blocking input (or flushes immediately if unmounted/switched before the timer fires), and switching to another `/sheets/:id` resets prior sheet draft/errors cleanly

#### Scenario: Controlled repeater and non-label interactive groups

- **WHEN** a `repeater` field starts empty (`[]`) or a user clicks the title of a `dots` or `repeater` field
- **THEN** no phantom item is fabricated, no infinite re-render occurs, and clicking the field title does not toggle dots or remove repeater rows

#### Scenario: Failed save rolls back optimistic state

- **WHEN** `apiClient.sheets.update` rejects with an error
- **THEN** the editor restores the previous server-confirmed sheet data, displays an error status/toast, and does not leave unconfirmed edits active as saved

### Requirement: Web Quick-Roll Dice Overlay

`/sheets/:id` SHALL provide a Quick Roll `<DiceOverlay>` modal at `z-[200]` above navigation chrome, closing on `Escape`, rendering roll banners in normal flow without `-50%` transform displacement, and listing numeric and formula attributes from the active sheet so the user can roll `1d20 + modifier` directly from the editor.

#### Scenario: Rolling an attribute in the Web Sheet Editor

- **WHEN** a user opens Quick Roll on `/sheets/:id` and selects an attribute
- **THEN** `<DiceOverlay>` displays the rolled `1d20`, attribute modifier, and total result centered in flow and closes when pressing `Escape`

### Requirement: Responsive Web Navigation Controls

On viewports below `1024px` where `Sidebar` is hidden, `BottomNav` SHALL provide Theme Toggle and Logout controls alongside primary navigation links so mobile web users have full parity for theme switching and signing out.

#### Scenario: Mobile web user toggles theme and logs out from BottomNav

- **WHEN** a user on a `< 1024px` viewport taps Theme Toggle or Logout in `BottomNav`
- **THEN** the active theme updates or the user is logged out and navigated to `/login`

### Requirement: Web Offline Queue, Connectivity Detection, and Sync Status UX

The Web application SHALL back `@master-sheet/api-client`'s offline mutation queue with `localStorage` persistence and browser `online`/`offline` connectivity monitoring, clear queued mutations on logout or session loss, display a sync status banner (`WebSyncStatusBanner`) and sheet editor `'Na fila (offline)'` indicator with a `"Tentar novamente"` retry action, and immediately roll back optimistic state on `4xx` or conflict errors.

#### Scenario: Web queues edits offline in localStorage and syncs when back online

- **WHEN** an authenticated Web user edits a sheet in `/sheets/:id` while `navigator.onLine` is `false` and later fires a browser `online` event
- **THEN** the coalesced sheet update is persisted in `localStorage`, the editor displays `'Na fila (offline)'` and `WebSyncStatusBanner` without rolling back the optimistic edit, and returning online flushes the mutation and reconciles the server response

#### Scenario: Web clears offline queue on logout

- **WHEN** the Web user logs out or loses their session
- **THEN** `webOfflineQueue.clear()` removes all pending offline mutations from memory and `localStorage`
