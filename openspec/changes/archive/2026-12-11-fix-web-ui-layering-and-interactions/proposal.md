## Why

An audit of `apps/web` and `packages/ui` uncovered user-reported visual layering regressions (`BuilderHeader` clipping `TagAutocomplete` via `overflow-hidden` and `TemplateCard` `z-20` action buttons bleeding above filter popovers), along with modal/drawer z-index traps, mobile layout overflows, infinite re-render/phantom-row bugs on `repeater` fields, builder canvas/inspector/draft lifecycle defects, sheet editor autosave/navigation data-loss races, and broken unauthenticated email-verification routing. Fixing these together stabilizes the Web application before Phase 1 feature delivery.

## What Changes

- Fix CSS stacking contexts and visual layering across `BuilderHeader`, `TemplateCard`, `SheetCard`, `TemplatesHub`, `FichasPage` (`Dashboard`), `TemplateDetailDrawer`, `DiceOverlayModal`, `JsonModal`, `Input` tooltips, `Login`, and `.animate-dice-in`.
- Make Web dynamic sheets and navigation responsive on `< 1024px` viewports (`DynamicFormMapper` responsive grid columns, `DotTracker` `flex-wrap` + `shrink-0`, and `BottomNav` theme toggle + logout controls via shared `useNavActions`).
- Convert `RepeaterField` into a controlled component wired through RHF `Controller` in `FieldInput`, eliminate its phantom row fabrication and infinite update loop, prevent `<label>` wrappers from triggering button clicks inside `dots`/`repeater`/`formula` fields, and fix repeater number input editing.
- Fix `StructureCanvas`, `FieldConfigForm`, `useBuilder`, and `TemplateBuilder` interaction bugs (`add-field` `'text'` option, explicit section/tab/field target IDs, event propagation stopping, `ChildEditor` label/ID editing with full-structure ID collision prevention, edit->create draft reset, window-focus edit preservation, JSON import reconciliation, save payload clearing for tags/description, and complete `shapeKey`).
- Fix `useSheetEditor` and `useSheetUpdateMutation` so `saveStatus` immediately reports `'saving'` during debounce, pending edits flush on unmount or sheet-ID switch, and switching sheets isolates state and mutations.
- Fix `TagAutocomplete` DOM `relatedTarget` focus containment, scrollbar `mouseDown` guard, and `Escape`/`Enter` keyboard handling; fix `useTagFilterState.clearTags` (`onChange`), `TemplatesHub` `searchParams` tab sync, pending button states, and `usePageClamp` pagination clamping on `page > 1`.
- Extract pure repeater item array mutation helpers (`appendRepeaterItem`, `updateRepeaterItem`, `removeRepeaterItem`) into `@master-sheet/contracts` for shared use across Web (`RepeaterField`) and Mobile (`RepeaterList`).
- Move `/email-verify`, `/verify-email`, and `/email-verified` outside `ProtectedRoute`, gate `ProtectedRoute`/`PublicRoute` on `useAuthStore.isBootstrapping`, guard `EmailVerify` auto-submission under `<React.StrictMode>`, style its primary button with `<Button>`, and fix `EmailVerified` `text-text-muted`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-template-builder`: Require unclipped builder header tag popovers, isolated template card stacking contexts, Escape-closable drawer/modal, responsive modal scroll, and reliable builder canvas, child editor, draft lifecycle, and save clearing behavior.
- `web-sheet-editor`: Require responsive grid columns and `DotTracker` wrapping, controlled repeater state without phantom rows or label-triggered buttons, accurate saving status with unmount/ID-switch flush and isolation, Escape-closable unshifted Quick Roll modal, and mobile bottom-nav theme/logout controls.
- `tag-management`: Require `TagAutocomplete` popover layering, blur cleanup, mouseDown preservation, keyboard handling, and `useTagFilterState.clearTags` change notification.
- `authentication`: Require public web email verification routes (`/email-verify`, `/verify-email`, `/email-verified`), StrictMode-safe single auto-submission, and `ProtectedRoute`/`PublicRoute` bootstrap gating before redirecting.

## Impact

- `packages/contracts`: `src/defaults.ts` (`appendRepeaterItem`, `updateRepeaterItem`, `removeRepeaterItem`) and unit tests.
- `packages/ui`: `src/dot-tracker/dot-tracker.web.tsx`.
- `apps/mobile`: `components/sheet/RepeaterList.tsx` (consuming shared repeater helpers).
- `apps/web`: `src/App.tsx`, `src/index.css`, `src/store/useAuthStore.ts`, `src/hooks/useEscapeKey.ts` (new), `src/hooks/useNavActions.ts` (new), `src/hooks/useListFilters.ts` (`usePageClamp`), `src/hooks/useTagFilterState.ts`, `src/components/layout/{Sidebar,BottomNav}.tsx`, `src/components/ui/{Input,PaginationControls,TagAutocomplete}.tsx`, `src/features/auth/pages/{Login,EmailVerify,EmailVerified}.tsx`, `src/features/builder/{hooks/useBuilder,pages/TemplateBuilder,components/BuilderHeader,components/JsonModal,components/StructureCanvas,components/FieldConfigForm}.tsx`, `src/features/dashboard/{pages/Dashboard,components/SheetCard}.tsx`, `src/features/sheets/{hooks/useSheetEditor,hooks/useSheetUpdateMutation,components/DynamicFormMapper,components/FieldInput,components/RepeaterField,components/DiceOverlayModal}.tsx`, `src/features/templates/{pages/TemplatesHub,components/TemplateCard,components/TemplateDetailDrawer}.tsx`, and unit/regression test suites.

## Workspace Impact

- `packages/contracts`: Owns the platform-neutral repeater item array mutation helpers (`appendRepeaterItem`, `updateRepeaterItem`, `removeRepeaterItem`) consumed by both `apps/web` and `apps/mobile`.
- `packages/ui`: Owns the responsive `flex-wrap` and `shrink-0` layout adjustment in the shared web primitive `packages/ui/src/dot-tracker/dot-tracker.web.tsx`.
- `apps/mobile`: Updates `apps/mobile/components/sheet/RepeaterList.tsx` to import the shared repeater helpers from `@master-sheet/contracts`.
- `apps/web`: Owns all app-local UI layering, layout, modal/drawer accessibility, dynamic form mapper/repeater bindings, template builder canvas/draft lifecycle, sheet editor autosave/isolation, `usePageClamp`, `TagAutocomplete` `relatedTarget` focus containment, and web router/auth bootstrap gating.
- No formula/engine rules, API transport helpers, visual tokens, or backend API routes are modified (`packages/sheet-engine`, `packages/api-client`, `packages/design-tokens`, and `apps/api` remain untouched).
