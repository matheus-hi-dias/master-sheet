## 1. Web Dashboard & Template Instantiation

- [x] 1.1 Connect `FichasPage` (`apps/web/src/features/dashboard/pages/Dashboard.tsx`) to `apiClient.sheets.list` via React Query with debounced search, pagination, loading/error/empty states, and character cards
- [x] 1.2 Add quick actions on `FichasPage` cards: Open (`/sheets/:id`), Duplicate (`apiClient.sheets.create`), and Delete (`apiClient.sheets.remove` with confirmation, optimistic removal, and rollback on error)
- [x] 1.3 Wire `TemplateDetailDrawer` (`apps/web/src/features/templates/components/TemplateDetailDrawer.tsx`) Create Sheet action to `apiClient.sheets.create` and navigate to `/sheets/:id`

## 2. Web Sheet Editor (`/sheets/:id`)

- [x] 2.1 Create `apps/web/src/features/sheets/pages/SheetEditorPage.tsx` and register protected route `/sheets/:id` in `apps/web/src/App.tsx`
- [x] 2.2 Integrate `DynamicFormMapper` with `sheet.template.structure` and `sheet.data`, editable character name, client-side `validateSheetData` check, debounced autosave (skipping initial mount emit), optimistic UI updates, automatic rollback on error, and save-status indicator
- [x] 2.3 Add Quick Roll `<DiceOverlay>` modal on `SheetEditorPage` using `@master-sheet/sheet-engine/formula` and `@master-sheet/contracts` (`NUMERIC_FIELD_TYPES`, `toNumber`)
- [x] 2.4 Stage pre-existing `apps/web/vite.config.ts` `optimizeDeps.include` update (`@master-sheet/sheet-engine/structure-editor`)

## 3. Tests & Verification

- [x] 3.1 Add Vitest tests for `FichasPage` (list, search, duplicate, optimistic delete + rollback) and `SheetEditorPage` (render, debounced autosave, optimistic rollback on error, dice roll overlay)
- [x] 3.2 Run `pnpm format`, `pnpm format:check`, `pnpm turbo run lint test build check-types`, `pnpm check:web-bundle`, `pnpm verify:design-system`, and `pnpm verify:invariants` and confirm all pass
