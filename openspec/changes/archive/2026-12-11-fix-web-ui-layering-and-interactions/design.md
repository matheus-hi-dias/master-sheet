## Context

Phase 0 audit (`docs/roadmap.md` § `0.2`) identified two classes of defects in `apps/web` and `packages/ui`:

1. **CSS Stacking Contexts, Layering & Responsive Overflow:** Missing stacking-context boundaries (`isolate`) on cards, `overflow-hidden` clipping popovers in `BuilderHeader` and `Login`, modals/drawers at `z-50` trapped under `Sidebar`/`BottomNav` (`z-[100]`), `.animate-dice-in` translating in-flow elements by `-50%`, unscrollable `JsonModal` on short viewports, fixed multi-column grids on mobile, and missing theme/logout controls on `BottomNav`.
2. **State, Accessibility & Routing Bugs:** Uncontrolled `RepeaterField` causing infinite RHF `watch()` loops and phantom rows, `<label>` wrappers firing first descendant buttons (`Remove item 1` / `Dot 1`), `StructureCanvas`/`FieldConfigForm`/`TemplateBuilder` state/ID bugs, `useSheetEditor` debounced data loss and cross-sheet state leakage, `TagAutocomplete` timer/scrollbar/keyboard defects, and `ProtectedRoute` redirecting before `bootstrap()` resolves or blocking email verification links.

## Goals / Non-Goals

**Goals:**

- Establish a deterministic z-index layer contract across `apps/web` without modifying design tokens.
- Keep `Sidebar`/`BottomNav`, `Dashboard`/`TemplatesHub` page clamping, and Web/Mobile repeater item array mutations DRY via `useNavActions`, `usePageClamp`, and `@master-sheet/contracts`.
- Make `RepeaterField` strictly controlled via React Hook Form `Controller`, remove `<label>` wrappers around button-containing fields, and stabilize `useSheetEditor` debounce/flush/ID switching.
- Fix all builder canvas, child editor, draft reset, JSON import, and save payload bugs.
- Ensure `TagAutocomplete` uses DOM-native `relatedTarget` containment instead of blur timers, and unauthenticated email verification links and deep links resolve cleanly after auth bootstrap.

**Non-Goals:**

- Adding new shared primitives to `@master-sheet/ui` or modifying visual tokens in `@master-sheet/design-tokens`.
- Modifying `apps/api`, `packages/sheet-engine`, or `packages/api-client`.

## Decisions

### 1. Z-Index Layer Contract

- Card surfaces (`TemplateCard`, `SheetCard`): `relative isolate` so internal `z-10`/`z-20` action overlays stay confined within each card.
- Card grids (`TemplatesHub`, `Dashboard`): `relative z-0`.
- Filter bars & `BuilderHeader`: `relative z-20` (without `overflow-hidden` on `BuilderHeader`), ensuring `TagAutocomplete` popovers (`z-30`) paint cleanly above sibling canvases, sticky preview, and card grids.
- App navigation chrome (`Sidebar`, `BottomNav`): `z-[100]`.
- Modal & drawer overlays (`TemplateDetailDrawer`, `DiceOverlayModal`, `JsonModal`): `z-[200]`, all wired to `useEscapeKey`.

### 2. Controlled `RepeaterField` & Non-Label Group Wrapper

- `FieldInput` binds `repeater` via `Controller` passing `items` and `onChange`. `RepeaterField` holds zero mirrored array state and zero `useEffect` sync loops, never fabricating a default row when `items` is `[]`, and delegates item array updates to `appendRepeaterItem`, `updateRepeaterItem`, and `removeRepeaterItem` in `@master-sheet/contracts` (shared with `apps/mobile/components/sheet/RepeaterList.tsx`).
- `RepeaterNumberInput` keeps local string state while typing (`''`, `'-'`, `'.'`, `'-.'`) and commits finite numbers immediately via `onChange`, normalizing on blur.
- `FieldInput` (and `RepeaterField` item rows) wrap labelable inputs (`number`, `text`, `textarea`, `select`, `checkbox`) in `<label>`, and wrap button/computed fields (`dots`, `repeater`, `formula`) in `<div role="group" aria-labelledby={labelId}>`.

### 3. `useBuilder` Explicit Targets & `TemplateBuilder` Draft Lifecycle

- `useBuilder` accepts optional explicit target IDs on tab/section/field mutations so clicking/editing an unselected section mutates that section rather than `selection.sectionId`, and exposes `reset()` and `importStructure(next)`.
- `StructureCanvas` stops propagation inside `iconButton` and section column `<select>`, uses `value=""` placeholder for Add Field (allowing `'text'` selection), and passes `collectAllIds(structure)` to `FieldConfigForm` so repeater child creation avoids top-level ID collisions.
- `TemplateBuilder` tracks `loadedTemplateIdRef` and sets `refetchOnWindowFocus: false` on `detailQuery` so window focus never wipes unsaved edits while edit->create navigation resets cleanly; `saveMutation` sends `description: draft.description.trim()` and `tags: normalizeTags(draft.tags.split(','))` and invalidates `['templates']`, `['tags', 'template']`, `['template', id]`, and `['template-detail', id]`.

### 4. `useSheetEditor` Pending Flush & Sheet-ID Isolation

- Scheduling the 500ms autosave immediately sets `saveStatus('saving')` and records `{ sheetId, data }` in `pendingPayloadRef`.
- A `flushPendingSave` helper flushes any pending payload on unmount or `id` switch (`apiClient.sheets.update` + React Query invalidation) and resets all editor state (`characterOverride`, `editedValues`, errors, refs).
- `useSheetUpdateMutation` captures `targetId = id` per mutation and guards local UI callbacks with `currentIdRef.current === targetId`.

### 5. Public Verification Routes & Auth Bootstrap Gate

- `useAuthStore` exposes `isBootstrapping` (initially `true`, set to `false` in `bootstrap()` `finally`).
- `ProtectedRoute` and `PublicRoute` render `<LoadingSpinner className="min-h-screen" />` while `isBootstrapping` is `true` instead of prematurely redirecting deep links.
- `/email-verify`, `/verify-email`, and `/email-verified` live as public top-level routes outside `ProtectedRoute`, and `EmailVerify` guards auto-submission with `autoSubmittedTokenRef` so `<React.StrictMode>` submits once.

## Risks / Trade-offs

- [Risk] Flushing pending autosave on unmount is fire-and-forget async and cannot block browser tab close. -> Mitigation: In-app route changes and sheet ID switches flush via `apiClient.sheets.update` and invalidate `['sheets']`/`['sheet', id]`; 500ms debounce remains short.
- [Risk] Extracting `useNavActions` and `useEscapeKey` adds two small hooks to `apps/web/src/hooks/`. -> Mitigation: Eliminates duplicate theme/logout/escape logic across `Sidebar`, `BottomNav`, and 3 modal/drawer overlays, keeping `pnpm check:duplication` clean.
