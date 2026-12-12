# mobile-template-builder Specification

## Purpose

Defines the mobile template gallery scope toggle, creator-lite builder drill-down, field configuration inspector, and build-time structure validation.

## Requirements

### Requirement: Mobile Template Gallery Scope Toggle

The mobile application SHALL allow browsing both the public gallery ("Explorar") and the logged-in user's own templates ("Meus modelos") via a segmented control above the template list, requesting `scope=mine` from the templates API when browsing personal templates.

#### Scenario: Switching Between Public Gallery and My Templates

- **WHEN** the user taps "Meus modelos" in the mobile templates tab
- **THEN** the app fetches and displays templates authored by the logged-in user (`scope=mine`) and pagination restarts from page 1

#### Scenario: Returning to the Public Gallery

- **WHEN** the user taps "Explorar" after browsing their own templates
- **THEN** the app refetches the public gallery with the same search and system filters still applied

### Requirement: Creator-Lite Mobile Template Builder

The mobile application SHALL provide a template builder accessible as a stack route (not an additional tab) that supports the full DSL editing loop in a phone-appropriate shape: create from blank or continue editing an existing user-owned template, with drill-down navigation (tabs → sections → fields), inline rename, drag-and-drop and chevron-based reorder, delete, raw JSON import/export, and metadata editing (name, description, system, public/private, tags). Persistence SHALL reuse the existing template create/update API, surfacing validation failures (`400`) as user-facing toasts positioned below the top safe-area inset (`Toast`), guarding failed edit loads against blank overwrites, rejecting blank template names, sending trimmed `description` (allowing clearing), and invalidating `['mobile-templates']` and `['tags', 'template']` on save.

#### Scenario: Editing an Existing User Template

- **WHEN** the user opens one of their own templates in the builder
- **THEN** if loading fails an error/retry view is shown without risking a blank overwrite; when loaded, the user can edit, clear `description`, and save while invalidating `['mobile-templates']` and `['tags', 'template']`

#### Scenario: Creating a Template From Blank

- **WHEN** the user starts a new blank template from "Meus modelos"
- **THEN** the builder seeds a default tab/section, rejects blank template names, displays toasts below `insets.top`, and persists a new template on save via `POST /templates`

### Requirement: Mobile Field Configuration Inspector

The mobile application SHALL provide a keyboard-avoiding bottom-sheet field inspector (`BottomSheetModal` wrapped in `KeyboardAvoidingView`) covering all DSL field types, including a formula editor with auto-derived dependency chips (from `extractIdentifiers`) and inline evaluated result feedback, and a repeater editor for nested `itemSchema` fields. The inspector SHALL allow adding options to `select` fields inside repeaters, preserve incomplete numeric prefixes (`"-"`, `"."`) in `NumberField` without `NaN`, allow editing `ID interno` with trailing underscores and committing on blur/submit/close, and deduplicate new repeater child IDs against all structure IDs (`collectAllIds`).

#### Scenario: Configuring a Formula Field

- **WHEN** the user edits a formula field in the mobile builder
- **THEN** dependency chips are derived from the expression, only numeric fields are offered, and an inline evaluation preview of the expression is rendered using the structure's seeded default values

#### Scenario: Proofreading a Formula Expression On Mobile

- **WHEN** the user inserts a dependency chip into a formula expression
- **THEN** the inspector shows a readout translating the referenced ids back to their field labels

#### Scenario: Configuring Repeater Children, Numeric Bounds, and Field IDs

- **WHEN** the user edits a repeater child `select` field, types `"-"` in `NumberField`, types `"str_mod"` in `ID interno`, or adds a new repeater child
- **THEN** `SelectConfig` allows adding options, `NumberField` avoids `NaN` mid-typing, `ID interno` commits cleanly on blur without mid-keystroke slugification, and new child IDs avoid collisions across the entire structure

### Requirement: Mobile Builder Live Preview

The mobile application SHALL render a preview of the current draft structure by reusing the existing dynamic sheet renderer, seeded with structure defaults, and remount the preview when the structure changes.

#### Scenario: Previewing Structural Edits

- **WHEN** the user opens the preview from the builder
- **THEN** a modal renders tabs, sections, and fields as the sheet will appear, rebuilt to reflect the latest structural changes

### Requirement: Mobile Build-Time Structure Validation

The mobile builder SHALL run cheap client-side checks — duplicate field ids, non-empty `itemSchema`, and resolvable formula dependencies — surfacing them inline, while delegating full depth-1 validation to the backend.

#### Scenario: Duplicate Field Id

- **WHEN** a structure contains two fields with the same id
- **THEN** the builder surfaces an inline error before the template can be saved

### Requirement: Mobile Builder Drag-and-Drop Reordering

The mobile template builder SHALL allow reordering tabs, sections, and fields via drag-and-drop handles powered by `react-native-gesture-handler` (`DraggableBuilderList`), disabling parent scroll while dragging and preserving `BuilderRow` up/down chevron buttons as accessible fallbacks, delegating all array reordering to `@master-sheet/sheet-engine/structure-editor`.

#### Scenario: Dragging a tab, section, or field reorders the draft structure

- **WHEN** the user drags a row handle across another item in `TabsLevel`, `SectionsLevel`, or `FieldsLevel` and releases
- **THEN** the builder invokes `handleReorderTabs`, `handleReorderSections`, or `handleReorderFields` to move the item to the target index while keeping chevron buttons functional

### Requirement: Mobile Builder Raw JSON Import and Export

The mobile template builder SHALL provide a raw JSON import/export bottom-sheet modal (`MobileJsonModal`) accessible from the builder header, allowing users to inspect/copy/share the formatted JSON structure and paste/validate/import raw JSON via shared `parseTemplateStructure`, updating `draft.structure` and `draft.system`, resetting drill-down state to tabs, and surfacing translated validation issues without mutating the draft on invalid input.

#### Scenario: Exporting and importing valid JSON in MobileJsonModal

- **WHEN** the user opens `MobileJsonModal`, copies or shares exported JSON, or validates and imports a valid `TemplateStructure` JSON payload
- **THEN** export copies/shares formatted JSON via `expo-clipboard` / `Share`, and valid import updates `draft.structure` and `draft.system`, resets drill-down level to tabs, and shows a confirmation toast

#### Scenario: Invalid JSON import preserves current draft

- **WHEN** the user attempts to import malformed JSON or a structure with duplicate field IDs in `MobileJsonModal`
- **THEN** translated validation errors are displayed inline and the builder's existing draft remains unchanged
