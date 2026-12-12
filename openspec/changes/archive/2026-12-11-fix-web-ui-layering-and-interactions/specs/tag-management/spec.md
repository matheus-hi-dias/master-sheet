## MODIFIED Requirements

### Requirement: Web & Mobile Tag Autocomplete and Management UI

Web SHALL provide a reusable `TagAutocomplete` component (`apps/web/src/components/ui/TagAutocomplete.tsx`) backed by `apiClient.tags.list`, integrated into `BuilderHeader.tsx` (`scope="template"`) and `TemplatesHub.tsx` / `Dashboard.tsx` (with `AND`/`OR` filter mode toggle). `TagAutocomplete` SHALL render its suggestion popover at `z-30`, preserve open state via DOM `relatedTarget` containment (without leaky blur timeouts) and `mouseDown` `preventDefault()` so scrollbar or chip clicks succeed, close on `Escape` or focus leaving the component, prevent unintended form submission on `Enter`, and `useTagFilterState.clearTags()` SHALL invoke its `onChange` callback. Mobile SHALL provide a dedicated `SheetTagsModal` for managing private sheet tags on `apps/mobile/app/sheets/[id].tsx` and tag filter chips on `apps/mobile/app/(tabs)/index.tsx`.

#### Scenario: Web tag autocomplete handles focus, scrollbar mouseDown, and Escape cleanly

- **WHEN** a user opens `TagAutocomplete` suggestions, presses `mouseDown` inside the popover, blurs to an internal element vs external element, or presses `Escape`
- **THEN** `mouseDown` and internal `relatedTarget` blur do not collapse the dropdown, external blur or `Escape` closes it immediately without dangling timers, and `clearTags()` notifies pagination listeners via `onChange`

#### Scenario: Mobile user manages sheet tags in dedicated modal

- **WHEN** a user opens `SheetTagsModal` on a character sheet in `apps/mobile` and adds or removes a tag
- **THEN** the modal queries `apiClient.tags.list({ scope: 'sheet' })` for suggestions and saves normalized tags via `apiClient.sheets.update`
