# web-template-builder Specification

## Purpose

Defines the web Templates Hub and two-pane visual template builder: discovery and filtering, live preview, raw JSON import/export, and legible formula authoring.

## Requirements

### Requirement: Tabbed Templates Discovery Hub

The web application SHALL provide a tabbed Templates Hub allowing users to toggle between "Community Gallery" (public & official templates) and "My Templates" (user-created private & published templates) with debounced search, system filters, and dynamic tag filtering. Tab state SHALL remain synchronized with URL search parameters (`?tab=mine`), template cards SHALL isolate internal action button stacking contexts (`isolate`) beneath filter popovers (`z-20`), card actions SHALL disable while mutations are pending, deleting the last item on `page > 1` SHALL clamp to a valid page rather than stranding the user, and `TemplateDetailDrawer` SHALL render above navigation chrome (`z-[200]`) and close on `Escape`.

#### Scenario: Switching Between Gallery and My Templates

- **WHEN** the user clicks the "My Templates" tab on the Templates Hub or navigates with `?tab=mine`
- **THEN** the hub synchronizes with the URL search parameter and fetches/displays templates authored by the logged-in user with edit, duplicate, and delete actions

#### Scenario: Filter dropdown renders above template cards

- **WHEN** the user opens the tag filter dropdown on the Templates Hub
- **THEN** the filter bar (`z-20`) and its popover (`z-30`) render above the isolated template card grid (`z-0`) without card action buttons bleeding through

#### Scenario: Opening Template Detail Drawer

- **WHEN** the user clicks "View Details" on a template card
- **THEN** the application opens a drawer at `z-[200]` above navigation chrome displaying template system info, author, tabs preview, fields summary, and quick action buttons, and closes when pressing `Escape`

### Requirement: Two-Pane Visual Template Builder

The web application SHALL provide a visual template builder with a two-pane layout: a left-hand structure canvas to configure tabs, sections, and field definitions, and a right-hand live preview rendering the dynamic form in real-time. `BuilderHeader` SHALL NOT clip its tag autocomplete popover (`overflow-hidden` removed, `relative z-20`), `StructureCanvas` SHALL allow adding `'text'` fields, targeting specific sections/tabs/fields cleanly without click-bubbling side effects, `ChildEditor` SHALL support editing repeater child labels and IDs without colliding with top-level structure IDs, `JsonModal` SHALL close on `Escape` and keep footer actions visible via flex scrolling on short viewports, `TemplateBuilder` SHALL preserve unsaved edits across window focus, reset when switching from edit to create mode, reconcile selection/system on JSON import, keep `BuilderPreview` synchronized across field type/default/repeater schema changes, and allow clearing `description` and `tags` on save while invalidating template queries.

#### Scenario: Real-Time Field Preview Update

- **WHEN** the user adds a new section or field (including `'text'`), changes field type, toggles a checkbox default, or edits repeater child fields
- **THEN** the right preview pane immediately renders the updated element without stale cached form state and enables interactive testing

#### Scenario: Raw JSON Import and Export

- **WHEN** the user opens the JSON modal or imports a valid template DSL JSON via the builder import modal
- **THEN** the modal closes on `Escape`, keeps action buttons accessible on short viewports, and the visual builder parses the JSON, reconciles active selection and `system` metadata, and populates all tabs, sections, and fields in the canvas and live preview

#### Scenario: Saving cleared metadata and preserving unsaved edits

- **WHEN** the user clears template description or tags and saves, or refocuses the browser window while editing
- **THEN** window focus does not overwrite unsaved edits, saving transmits empty description/tags to clear them and invalidates `['templates']` and `['template', id]`, and navigating to `/templates/builder` resets to a blank draft

### Requirement: Clarified Formula Authoring

The web builder's field inspector SHALL make formula references legible: dependency chips SHALL display the field label together with its id, the expression SHALL be accompanied by an id→label readout, dependency candidates SHALL be limited to numeric field types, the field id SHALL be editable (with a generate-from-label action), and the inline preview SHALL evaluate the expression against the structure's seeded default values rather than an empty context.

#### Scenario: Proofreading a Formula Expression

- **WHEN** the user inserts one or more dependency chips into a formula expression
- **THEN** the inspector renders a readout translating each id back to its field label so the expression is human-readable

#### Scenario: Previewing a Formula With Seeded Values

- **WHEN** the user is editing a valid formula expression
- **THEN** the inspector shows the computed numeric result using the dependency values seeded from the structure defaults

#### Scenario: Readable Dependency Chips

- **WHEN** the user opens the dependency candidate list for a formula field
- **THEN** only numeric-capable fields (`number`, `dots`, `checkbox`) are offered and each chip shows its label alongside its id
