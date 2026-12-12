# Tasks: `mobile-builder-parity`

## 1. Shared Structure Engine & Web Deduplication (`packages/sheet-engine`, `apps/web`)

- [x] 1.1 Add unit tests in `packages/sheet-engine/test/structure-editor.test.ts` for `reorderTabs`, `reorderSections`, `reorderFields`, and `parseTemplateStructure`
- [x] 1.2 Implement `reorderArray`, `reorderTabs`, `reorderSections`, `reorderFields`, and `parseTemplateStructure` in `packages/sheet-engine/src/structure-editor.ts`, then run `test` and `build`
- [x] 1.3 Update `apps/web` (`JsonModal.tsx`, `structureImport.test.ts`) to import `parseTemplateStructure` from `@master-sheet/sheet-engine/structure-editor` and delete `apps/web/src/features/builder/lib/structureImport.ts`

## 2. Mobile Dependencies, Drag-and-Drop & Raw JSON Parity (`apps/mobile`)

- [x] 2.1 Install Expo SDK 58 compatible `react-native-gesture-handler@~3.3.0` and `expo-clipboard@~58.0.4` via `pnpm`, add Jest mocks to `apps/mobile/jest.setup.js`, and wrap `apps/mobile/app/_layout.tsx` in `GestureHandlerRootView`
- [x] 2.2 Implement `DraggableBuilderList`, `BuilderRow` `dragHandle` support, `MobileJsonModal`, and `useBuilder`/`app/builder.tsx` integration
- [x] 2.3 Add Jest tests in `apps/mobile/__tests__/mobile-builder-parity.test.tsx` covering drag-and-drop reordering, chevron fallback, JSON export copy/share, and JSON import validation/state reset, and verify Metro config/resolution

## 3. Verification

- [x] 3.1 Run `check-types`, `lint`, `test` on `sheet-engine`, `web`, and `mobile`, plus `pnpm verify:invariants`, `pnpm check:token-drift`, `pnpm format:check`, and `openspec validate "mobile-builder-parity" --type change --strict`
