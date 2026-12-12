## Why

Mobile's Creator-Lite template builder already covers drill-down editing, field configuration, and multi-tab live preview, but still lacks desktop parity for drag-and-drop reordering of tabs/sections/fields and raw JSON structure import/export. Closing this parity gap gives mobile authors the same structural power while keeping shared structure mutations and JSON validation unified in `@master-sheet/sheet-engine`.

## What Changes

- Hoist `parseTemplateStructure` and `TemplateStructureParseResult` from `apps/web` into `@master-sheet/sheet-engine/structure-editor` and add index-based `reorderTabs`, `reorderSections`, and `reorderFields` helpers.
- Update Web (`apps/web`) `JsonModal` and `structureImport.test.ts` to consume `@master-sheet/sheet-engine/structure-editor` directly and remove the app-local `structureImport.ts` file.
- Install Expo SDK 58 compatible `react-native-gesture-handler@~3.3.0` and `expo-clipboard@~58.0.4` in `apps/mobile` with Jest mocks, wrap root in `GestureHandlerRootView`, add `DraggableBuilderList` (drag-handle pan reordering alongside chevron fallbacks), add `MobileJsonModal` (export copy/share + import paste/validation), and wire both into `useBuilder` and `app/builder.tsx`.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `sheet-engine`: Add index-based `reorderTabs`, `reorderSections`, `reorderFields` and shared `parseTemplateStructure` in `@master-sheet/sheet-engine/structure-editor` so Web and Mobile share one implementation.
- `mobile-template-builder`: Add drag-and-drop tab/section/field reordering (preserving chevron fallbacks) and raw JSON import/export modal parity to `apps/mobile/app/builder.tsx`.

## Workspace Impact

- `packages/contracts`: Owns `formatValidationIssues` in `src/messages.ts` so Web and Mobile JSON modals format validation issues identically.
- `packages/sheet-engine`: Owns index-based `reorderTabs`, `reorderSections`, `reorderFields`, and `parseTemplateStructure` / `TemplateStructureParseResult` in `src/structure-editor.ts`.
- `apps/web`: Updates `JsonModal.tsx` and `structureImport.test.ts` to import `parseTemplateStructure` from `@master-sheet/sheet-engine/structure-editor` and deletes `apps/web/src/features/builder/lib/structureImport.ts`.
- `apps/mobile`: Installs `react-native-gesture-handler@~3.3.0` and `expo-clipboard@~58.0.4`, adds Jest mocks in `jest.setup.js`, wraps `app/_layout.tsx` in `GestureHandlerRootView`, adds `DraggableBuilderList` and `MobileJsonModal`, and updates `BuilderRow.tsx`, `hooks/useBuilder.ts`, and `app/builder.tsx`.

## Impact

- Affected workspaces: `packages/sheet-engine`, `apps/web`, `apps/mobile`, `openspec/specs/*`, `docs/roadmap.md`.
- New Mobile dependencies: `react-native-gesture-handler@~3.3.0`, `expo-clipboard@~58.0.4`.
- No API schema or backend endpoint changes required.
