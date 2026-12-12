# mobile-dynamic-sheets Specification

## Purpose

Defines the mobile dynamic sheet renderer, tab navigation, and contextual dice roller driven by a template's DSL structure.

## Requirements

### Requirement: Dynamic Mobile Sheet Form Rendering

The mobile application SHALL render character sheets dynamically according to the template's structured tabs and field definitions, replacing static hardcoded D&D attributes. `NumberStepper` SHALL compare `current` strictly against `min`/`max` bounds for disabled states and apply step deltas relative to clamped `current`, and `FieldInput` / `RepeaterList` SHALL enforce `maxLength` on `textarea` and repeater `text`/`textarea` inputs.

#### Scenario: Rendering Non-D&D Template Tabs

- **WHEN** a user opens a character sheet based on a Vampire V5 or custom template
- **THEN** the mobile app renders the specific tabs defined in the template (e.g., Disciplines, Blood Tracks) with touchable dot trackers and steppers

#### Scenario: Dynamic Field Value Modification

- **WHEN** a user interacts with a stepper or dot counter on the mobile sheet
- **THEN** the local state updates optimistically and triggers debounced auto-save mutation to the backend, while `NumberStepper` disables decrement/increment at exact `min`/`max` bounds

### Requirement: Contextual Attribute Dice Roller

The mobile application SHALL provide a floating action button (FAB) dice roller that dynamically extracts numeric attributes from the active sheet structure, allowing quick roll selections with appropriate modifiers.

#### Scenario: Quick Roll Selection

- **WHEN** the user taps the FAB dice roller
- **THEN** a contextual modal presents the list of attributes from the active sheet for the user to roll against

### Requirement: Typed Sheet Persistence Integration

The mobile application SHALL use `apiClient.sheets` (`list`, `create`, `detail`, `update`) instead of raw `apiClient.request('/sheets...')` calls and `SHEETS_ENABLED` gating, and SHALL consume canonical `character` and `updatedAt` fields from `@master-sheet/contracts`. `(tabs)/_layout.tsx` SHALL hide duplicate native tab headers (`headerShown: false`), `(tabs)/index.tsx` SHALL support infinite pagination beyond 20 sheets and render `ErrorRetryView` with pull-to-refresh and Retry action on error, `(tabs)/templates.tsx` SHALL render `ErrorRetryView` on error and invalidate `['mobile-sheets']` when creating a sheet, `TemplatePreviewBottomSheet` SHALL use collision-free keys, and `app/sheets/[id].tsx` SHALL debounce partial `PATCH` autosaves by 500ms, preserve local typing across mutation cache updates, and flush pending edits on unmount.

#### Scenario: Mobile sheets tab lists persisted user sheets

- **WHEN** an authenticated user opens the Sheets tab in `apps/mobile`
- **THEN** the screen fetches sheets via `apiClient.sheets.list()` with infinite pagination beyond 20 records, renders each sheet's `character` name and `template.name`, and offers pull-to-refresh + Retry on load failure

#### Scenario: Mobile template gallery instantiates a real sheet

- **WHEN** a user creates a sheet from a template in `apps/mobile`
- **THEN** the app calls `apiClient.sheets.create({ templateId, character, data: {} })`, invalidates `['mobile-sheets']`, and navigates to `/sheets/${data.id}` without mock gating

#### Scenario: Mobile sheet detail loads and auto-saves via typed client

- **WHEN** a user edits fields rapidly in `apps/mobile/app/sheets/[id].tsx`
- **THEN** rapid valid edits collapse into a single 500ms debounced `apiClient.sheets.update(id, { data })` call without clobbering subsequent typing on cache updates, and unmount flushes any pending edit

### Requirement: Mobile Private Sheet Tag Management and Filtering

The mobile application SHALL display private sheet tags and provide a dedicated `SheetTagsModal` on `apps/mobile/app/sheets/[id].tsx` for adding/removing tags via `apiClient.sheets.update` (preserving `draftTags` and `input` across parent re-renders while open), as well as private tag filter chips on `apps/mobile/app/(tabs)/index.tsx` backed by `apiClient.tags.list({ scope: 'sheet' })` and `apiClient.sheets.list({ tags })` where selected tags absent from `availableTags` remain visible and deselectable in `TagFilterBar`.

#### Scenario: Mobile sheets list filters by private tag chip

- **WHEN** a user selects a private tag chip on the Mobile Sheets tab, even if that tag is absent from the capped `availableTags` list
- **THEN** `TagFilterBar` keeps the selected tag chip visible and deselectable and `apiClient.sheets.list({ tags })` returns matching sheets

#### Scenario: SheetTagsModal preserves unsaved tag drafts while open

- **WHEN** `SheetTagsModal` is open and its parent sheet component re-renders
- **THEN** the user's `draftTags` and typed tag input remain intact until saved or closed

### Requirement: Mobile Offline Queue, Connectivity Detection, and Sync Status UX

The Mobile application SHALL back `@master-sheet/api-client`'s offline mutation queue with `@react-native-async-storage/async-storage` persistence and real-time `@react-native-community/netinfo` connectivity monitoring, clear queued mutations on logout or session loss, display `MobileSyncStatusBanner` and a queued status indicator with a `"Tentar novamente"` retry action, and immediately roll back optimistic state on `4xx` or conflict errors.

#### Scenario: Mobile queues edits offline in AsyncStorage and syncs on NetInfo reconnect

- **WHEN** an authenticated Mobile user edits a sheet in `apps/mobile/app/sheets/[id].tsx` while `NetInfo` reports offline and later transitions back online
- **THEN** the coalesced sheet update is persisted in `AsyncStorage`, the optimistic UI remains intact with `MobileSyncStatusBanner` visible, and reconnecting flushes the mutation and reconciles the cached sheet

#### Scenario: Mobile clears offline queue on logout

- **WHEN** the Mobile user logs out or their session ends
- **THEN** `mobileOfflineQueue.clear()` clears all pending offline mutations from memory and `AsyncStorage`
