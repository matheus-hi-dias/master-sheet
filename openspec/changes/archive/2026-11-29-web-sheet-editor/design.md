## Context

The Web SPA (`apps/web`) already contains `DynamicFormMapper` (`apps/web/src/features/sheets/components/DynamicFormMapper.tsx`), `FichasPage` placeholder (`apps/web/src/features/dashboard/pages/Dashboard.tsx`), and `TemplateDetailDrawer` (`apps/web/src/features/templates/components/TemplateDetailDrawer.tsx`). `sheets-module` added `apiClient.sheets.*` (`list`, `detail`, `create`, `update`, `remove`) backed by `@master-sheet/contracts` and `@master-sheet/sheet-engine`.

## Goals / Non-Goals

**Goals:**

- Replace the static `FichasPage` placeholder with a live React Query-powered sheet dashboard supporting search, pagination, open, duplicate, and optimistic delete.
- Enable sheet instantiation from `TemplateDetailDrawer`.
- Implement `/sheets/:id` (`SheetEditorPage`) with `DynamicFormMapper`, editable character name, client-side `validateSheetData`, debounced autosave, optimistic UI + rollback on error, and a `<DiceOverlay>` quick-roll modal.

**Non-Goals:**

- Private sheet tag editing/filtering on Web (belongs to `tag-management` and will be composed once both branches merge).
- Offline mutation queueing across browser restarts (`offline-sync` change).

## Decisions

### 1. Guarding `DynamicFormMapper` initial mount emit

- **Decision:** In `SheetEditorPage`, serialize the last server-confirmed/seeded `SheetData` snapshot (`JSON.stringify`) and ignore `DynamicFormMapper.onChange` callbacks until the user actually modifies a field value relative to that snapshot. Also increment a `formRevision` key when rolling back after a server error so `DynamicFormMapper` re-initializes to the restored `initialValues`.
- **Rationale:** `DynamicFormMapper` invokes `onChange(watchedValues)` inside a `useEffect` on mount and does not reset `react-hook-form` state if `initialValues` mutates without remounting. Using a snapshot ref prevents spurious `PATCH /sheets/:id` calls on page open, and bumping `formRevision` guarantees clean visual rollback on error.

### 2. Debounced Autosave + React Query Optimistic Updates

- **Decision:** Debounce `data` mutations by `500ms` via `useEffect`/`setTimeout` while validating synchronously with `validateSheetData` before queuing the mutation. Update the `['sheet', id]` React Query cache in `onMutate`, restore the previous snapshot and bump `formRevision` on `onError` (surfacing `toast.error`), and reconcile with the server `SheetDetail` (including fresh `computed` values) on `onSuccess`.
- **Rationale:** Satisfies `openspec/specs/sheet-engine/spec.md` (Autosave & Debounce + Optimistic UI & Rollback) without blocking typing.

### 3. Optimistic Delete on `FichasPage`

- **Decision:** Confirm deletion via `window.confirm`, optimistically remove the card from the active `['sheets', ...]` query cache in `onMutate`, roll back on `onError` with `toast.error`, and invalidate `['sheets']` in `onSettled`.
- **Rationale:** Provides instant visual feedback while maintaining safety against accidental deletion or network failure.

### 4. Quick-Roll `<DiceOverlay>`

- **Decision:** Collect rollable numeric and formula attributes from `sheet.template.structure` (evaluating formulas via `evaluateFormula` from `@master-sheet/sheet-engine/formula` and coercing numeric values via `toNumber` from `@master-sheet/contracts`) and display an accessible `<DiceOverlay>` modal with a `1d20 + modifier` roll animation/result per `docs/screens/editor.md`.
- **Rationale:** Matches mobile's dice roller behavior while keeping all CSS styles strictly token-compliant (`check:token-drift`).

## Risks / Trade-offs

- **Unmounted dirty edits during debounce:** Navigating away before the `500ms` timer fires could drop the last keystroke. → Mitigation: Flush pending debounced save on unmount or trigger immediate save on character name blur/submit, and clean up timers properly.
- **Cross-app duplication check (`check:duplication`):** Collecting dice attributes resembles `apps/mobile/app/sheets/[id].tsx`. → Mitigation: Keep the web implementation concise or place any pure attribute-extraction logic cleanly in `@master-sheet/sheet-engine` if needed, verifying with `pnpm check:duplication`.
