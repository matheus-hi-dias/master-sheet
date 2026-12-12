## Why

Phase 0 audit (`docs/roadmap.md` § `0.3`) identified a critical React Native runtime crash in `@master-sheet/ui` (`<Tag>` rendering raw text nodes from multi-node JSX children outside `<Text>`), alongside mobile UI chrome regressions (double tab headers, builder toast clipped behind status bar/notch), mobile sheet editor autosave/clobbering races, `NumberStepper` clamping/disabled bugs, `FieldInspectorSheet` editing defects, stale query caches across logout/sheet creation, and list error/pagination gaps. Resolving these stabilizes `apps/mobile` and `@master-sheet/ui` before Phase 1 parity work.

## What Changes

- Wrap multi-node JSX, numeric, and mixed children cleanly inside `<Text>` in `packages/ui/src/tag/tag.native.tsx` so React Native never crashes with `Text strings must be rendered within a <Text> component`.
- Remove duplicate native tab headers in `apps/mobile/app/(tabs)/_layout.tsx` (`headerShown: false`), position `Toast` below `useSafeAreaInsets().top` in `apps/mobile/components/builder/Toast.tsx`, and update the `verify-email.tsx` heading after verification completes.
- Add 500ms debounced autosave with unmount flush and derived non-clobbering local draft overlay in `apps/mobile/app/sheets/[id].tsx`, fix `NumberStepper` bounds/clamped delta, enforce `maxLength` on `textarea` and repeater text inputs, and isolate `SheetTagsModal` draft state from parent re-renders.
- Wrap `BottomSheetModal` in `KeyboardAvoidingView`, fix `FieldInspectorSheet` repeater-child `select` option adding (`SelectConfig` self-owned state), non-`NaN` `NumberField` editing, blur/submit-committed `ID interno` editing, and full-structure child ID deduplication, and guard `builder.tsx` against failed template loads, blank template names, cleared descriptions, duplicate error keys, and stale template/tag caches.
- Clear React Query cache on mobile logout and session expiry (`AuthContext.tsx`), invalidate `['mobile-sheets']` after template sheet instantiation, extract `ErrorRetryView` for pull-to-refresh/retry error states on Sheets & Templates tabs, add infinite pagination on `(tabs)/index.tsx`, keep out-of-window selected tags deselectable in `TagFilterBar`, and fix `TemplatePreviewBottomSheet` duplicate label keys.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `shared-ui-primitives`: Require native `<Tag>` to wrap multi-node JSX arrays, numbers, and mixed children safely inside `<Text>` without crashing React Native.
- `mobile-dynamic-sheets`: Require 500ms debounced autosave with unmount flush and non-clobbering local draft overlay, accurate `NumberStepper` bounds/clamping, `maxLength` enforcement, infinite pagination on Mobile Sheets, pull-to-refresh/retry error views, `TagFilterBar` out-of-window selected tag retention, stable `SheetTagsModal` draft state, and `['mobile-sheets']` invalidation on sheet creation.
- `mobile-template-builder`: Require safe-area `Toast`, `KeyboardAvoidingView` in `BottomSheetModal`, working child `select` option addition, non-`NaN` `NumberField`, blur-committed `ID interno`, full-structure child ID deduplication, load-error guard, non-empty template name validation, description clearing, and template/tag cache invalidation.
- `authentication`: Require mobile logout and session loss to clear React Query cache (`queryClient.clear()`), and `verify-email.tsx` to update its heading after verification settles.

## Impact

- `packages/contracts`: `src/defaults.ts` (`ParsedNumericInput`, `parseNumericInput`) and `test/contracts.test.ts`.
- `packages/ui`: `src/tag/tag.native.tsx`.
- `apps/web`: `src/features/sheets/components/RepeaterField.tsx` (consumes shared `parseNumericInput`).
- `apps/mobile`: `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/templates.tsx`, `app/auth/verify-email.tsx`, `app/builder.tsx`, `app/sheets/[id].tsx`, `components/BottomSheetModal.tsx`, `components/ErrorRetryView.tsx` (new), `components/InfiniteFlatList.tsx` (new), `components/TagFilterBar.tsx`, `components/TemplatePreviewBottomSheet.tsx`, `components/builder/FieldInspectorSheet.tsx`, `components/builder/Toast.tsx`, `components/sheet/FieldInput.tsx`, `components/sheet/NumberStepper.tsx`, `components/sheet/RepeaterList.tsx`, `components/sheet/SheetTagsModal.tsx`, `components/sheet/SheetTextInput.tsx` (new), `context/AuthContext.tsx`, and Jest test suites.

## Workspace Impact

- `packages/contracts`: Owns the platform-neutral `parseNumericInput` draft numeric parsing helper consumed by both `apps/web` and `apps/mobile`.
- `packages/ui`: Owns multi-node JSX and numeric text child wrapping in the shared native primitive `packages/ui/src/tag/tag.native.tsx`.
- `apps/web`: Consumes `parseNumericInput` in `RepeaterField.tsx` instead of keeping an app-local duplicate.
- `apps/mobile`: Owns all app-local mobile runtime, navigation header, safe-area toast, debounced sheet autosave, `NumberStepper`, `BottomSheetModal` keyboard avoidance, `FieldInspectorSheet` editing UX, `AuthContext` cache clearing, React Query invalidations, `ErrorRetryView`, `InfiniteFlatList`, `SheetTextInput`, infinite sheets pagination, `TagFilterBar`, `SheetTagsModal`, `maxLength` props, `TemplatePreviewBottomSheet` keys, and `verify-email.tsx` heading.
- No sheet-engine formula rules, API transport helpers, or visual tokens are introduced or modified (`packages/sheet-engine`, `packages/api-client`, `packages/design-tokens`, and `apps/api` remain untouched).
