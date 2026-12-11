## Context

Phase 0 audit (`docs/roadmap.md` § `0.3`) surfaced mobile-specific runtime, layout, and state-management bugs:

1. `<Tag>` native renderer (`packages/ui/src/tag/tag.native.tsx`) crashes React Native whenever callers pass multi-node JSX (`{tag} ×`, `+ {suggestion.name}`).
2. `apps/mobile/app/(tabs)/_layout.tsx` enables native headers simultaneously with custom `<SafeAreaView edges={['top']}>` screen headers, and `Toast` ignores top safe-area insets.
3. `apps/mobile/app/sheets/[id].tsx` dispatches `PATCH /sheets/:id` on every keystroke and resets `localData` on cache updates, clobbering fast typing.
4. `NumberStepper`, `FieldInspectorSheet`, `BottomSheetModal`, `SheetTagsModal`, `builder.tsx`, `AuthContext`, `TagFilterBar`, and the Sheets/Templates list screens suffer from state resets, `NaN` parsing, `ID interno` mid-typing slugification, missing keyboard avoidance, missing cache clears/invalidations, and missing error-retry / pagination support.

## Goals / Non-Goals

**Goals:**

- Make native `<Tag>` crash-proof for string, number, array, and mixed JSX children while preserving a single `<Text>` for inline string arrays (`{tag} ×`).
- Eliminate duplicate tab headers and notch-clipped builder toasts.
- Implement 500ms debounced autosave with unmount flush and derived non-clobbering local draft overlay on `app/sheets/[id].tsx` (matching `openspec/specs/sheet-engine/spec.md`).
- Keep `NumberField` and `ID interno` drafts isolated while focused without `useEffect` state sync (`react-hooks/set-state-in-effect` clean).
- Extract `ErrorRetryView`, `InfiniteFlatList`, and `SheetTextInput` in `apps/mobile/components/` to share error/pull-to-refresh UI, paginated `FlatList` scaffolding, and styled text inputs cleanly without cross-file JSX clones.

**Non-Goals:**

- Drag-and-drop reordering or JSON import/export on mobile builder (deferred to `1.3` `mobile-builder-parity`).
- Modifying `apps/api`, `packages/sheet-engine`, `packages/api-client`, or `packages/design-tokens`.

## Decisions

### 1. Recursive Native `<Tag>` Child Normalization

- `renderTagChildren(children, textClassName)` converts `children` via `React.Children.toArray(children)`.
- When every flattened node is `string | number`, it renders `<Text className={textClassName}>{children}</Text>` so `{tag} ×` renders cleanly inside one `<Text>`.
- Otherwise, each `string | number` node is wrapped individually in `<Text key={index} className={textClassName}>{node}</Text>` while element nodes pass through untouched.

### 2. Derived Overlay & 500ms Debounced Sheet Autosave

- `app/sheets/[id].tsx` avoids `useEffect` `setLocalData(defaults)` clobbering by keeping `editedState = { sheetId, values }` overlaid atop `baseDefaults` (`structureDefaultValues(structure, sheet.data)`).
- Rapid valid edits accumulate into `pendingPatchRef.current` and schedule a single 500ms `setTimeout` (`saveStatus = 'saving'`).
- `onSuccess` clears `editedState` and marks `'saved'` only when no new timer or dirty keys are pending; unmount cleanup flushes any pending patch via `apiClient.sheets.update`.

### 3. Focus-Isolated Draft Inputs & Self-Owned `SelectConfig`

- `NumberField` (mobile) and `RepeaterNumberInput` (web) track `draft` while focused and classify input drafts with shared `parseNumericInput` (`@master-sheet/contracts`), ignoring `'incomplete'` prefixes (`'-'`, `'.'`, `'-.'`) and `'invalid'` strings until finite and clearing via `undefined` when empty on mobile.
- `ID interno` tracks `idFocused` + `idDraft` and commits trimmed non-empty IDs on blur, submit, or modal close (while Sparkles still generates from `slugify(field.label)`).
- `SelectConfig` owns its own `newOption` state (mounted per `key={field.id}`), so `ChildConfig` for repeater `select` fields works identically to top-level `select`.
- `SheetTagsModal` renders `SheetTagsModalContent` only while `visible` is `true`, initializing `draftTags` and `input` once on mount without resetting on parent re-renders.

### 4. Cache Isolation & Shared `ErrorRetryView`

- `AuthContext` clears `queryClient.clear()` on `logout()` and when a previously authenticated session transitions to `null`.
- `ErrorRetryView` provides a single shared pull-to-refresh `ScrollView` + Retry button for `(tabs)/index.tsx` and `(tabs)/templates.tsx`.

## Risks / Trade-offs

- [Risk] `apps/mobile` Jest runs in Node with `jest-expo` and can hang on open `@tanstack/query-core` timers if test `QueryClient` instances retain GC timers. -> Mitigation: All new mobile tests use `gcTime: 0`, `retry: false`, and `cleanup()` + `queryClient.clear()` in `afterEach`, verified by clean `pnpm --filter @master-sheet/mobile test` exit.
