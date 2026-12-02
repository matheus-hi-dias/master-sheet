## Why

`sheets-module` delivered the backend persistence and typed `@master-sheet/api-client` endpoints for character sheets, yet `apps/web` still renders an empty static placeholder on `/fichas`, shows a "coming soon" toast on template instantiation, and lacks a `/sheets/:id` editor route. Implementing `web-sheet-editor` (Phase 3 of `docs/roadmap.md`) unlocks full character sheet creation, management, and dynamic editing on the Web SPA.

## What Changes

- **Web Dashboard (`apps/web/src/features/dashboard/pages/Dashboard.tsx`)**: Connect `FichasPage` to `apiClient.sheets.list` via React Query with debounced search, pagination, loading/error/empty states, character cards, and quick actions (Open, Duplicate, Delete with optimistic removal and rollback on error).
- **Template Instantiation (`apps/web/src/features/templates/components/TemplateDetailDrawer.tsx`)**: Wire the "Create Sheet" action to `apiClient.sheets.create` and navigate directly to `/sheets/:id`.
- **Web Sheet Editor (`apps/web/src/features/sheets/pages/SheetEditorPage.tsx` & `apps/web/src/App.tsx`)**:
  - Register protected route `/sheets/:id` inside `DashboardLayout`.
  - Fetch sheet details via `apiClient.sheets.detail(id)` and render `DynamicFormMapper` with `sheet.template.structure` and `sheet.data`.
  - Support editable character name, client-side `validateSheetData` validation, debounced autosave (~500ms) skipping initial mount/unchanged payloads, React Query optimistic UI updates, automatic rollback on mutation error, and live save-status feedback (`Saved` / `Saving...` / `Error`).
  - Provide a Quick Roll / `<DiceOverlay>` modal for numeric and formula attributes using `@master-sheet/sheet-engine/formula` and `@master-sheet/contracts` (`NUMERIC_FIELD_TYPES`, `toNumber`).
- **Vite Config (`apps/web/vite.config.ts`)**: Include the pre-existing `@master-sheet/sheet-engine/structure-editor` entry in `optimizeDeps.include`.
- **Tests (`apps/web`)**: Add Vitest tests covering `FichasPage` (list, search, duplicate, delete + rollback) and `SheetEditorPage` (dynamic rendering, debounced autosave, optimistic rollback on error, and dice roll overlay).

## Capabilities

### New Capabilities

- `web-sheet-editor`: Web character sheet dashboard (`FichasPage`), template-to-sheet instantiation, and `/sheets/:id` dynamic sheet editor with debounced autosave, optimistic UI rollback, and quick-roll dice overlay.

### Modified Capabilities

- None.

## Workspace Impact

- **`apps/web`**: Owns `FichasPage` integration, `TemplateDetailDrawer` sheet instantiation, `SheetEditorPage`, `/sheets/:id` route in `App.tsx`, `vite.config.ts` pre-bundling config, and Vitest specs.
- **`packages/sheet-engine`**: Owns shared `collectRollableAttributes` (`formula.ts`) consumed by both `apps/web` and `apps/mobile` for quick-roll attribute extraction.
- **`packages/contracts`**: Consumed as-is (`SheetSummary`, `SheetDetail`, `structureDefaultValues`, `issueMessageKey`); no new shared package primitives are duplicated in `apps/web`.
- **Visual tokens / shared UI primitives**: None introduced (`@master-sheet/ui/button` and existing Tailwind theme tokens are reused).

## Impact

- **Web App (`apps/web`)**: Adds `/sheets/:id` route, activates `FichasPage` and `TemplateDetailDrawer` sheet creation, and adds unit/integration tests.
- **API / Database / Mobile**: No changes required.
