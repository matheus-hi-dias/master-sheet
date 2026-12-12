## MODIFIED Requirements

### Requirement: Creator-Lite Mobile Template Builder

The mobile application SHALL provide a template builder accessible as a stack route (not an additional tab) that supports the full DSL editing loop in a phone-appropriate shape: create from blank or continue editing an existing user-owned template, with drill-down navigation (tabs → sections → fields), inline rename, drag-and-drop and chevron-based reorder, delete, raw JSON import/export, and metadata editing (name, description, system, public/private, tags). Persistence SHALL reuse the existing template create/update API, surfacing validation failures (`400`) as user-facing toasts positioned below the top safe-area inset (`Toast`), guarding failed edit loads against blank overwrites, rejecting blank template names, sending trimmed `description` (allowing clearing), and invalidating `['mobile-templates']` and `['tags', 'template']` on save.

#### Scenario: Editing an Existing User Template

- **WHEN** the user opens one of their own templates in the builder
- **THEN** if loading fails an error/retry view is shown without risking a blank overwrite; when loaded, the user can edit, clear `description`, and save while invalidating `['mobile-templates']` and `['tags', 'template']`

#### Scenario: Creating a Template From Blank

- **WHEN** the user starts a new blank template from "Meus modelos"
- **THEN** the builder seeds a default tab/section, rejects blank template names, displays toasts below `insets.top`, and persists a new template on save via `POST /templates`

## ADDED Requirements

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
