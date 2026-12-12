# Design: Mobile Builder Parity (`mobile-builder-parity`)

## Shared Structure Operations (`packages/sheet-engine`)

1. **Index-Based Reordering**:
   - `reorderArray<T>(items, fromIndex, toIndex)` clamps bounds safely and returns the original array reference when indices match or are out of range.
   - `reorderTabs(structure, fromIndex, toIndex)`, `reorderSections(structure, tabId, fromIndex, toIndex)`, and `reorderFields(structure, tabId, sectionId, fromIndex, toIndex)` compose `reorderArray` immutably.
2. **Shared Raw JSON Parser**:
   - `parseTemplateStructure(raw)` and `TemplateStructureParseResult` move into `packages/sheet-engine/src/structure-editor.ts`, combining `JSON.parse` error normalization (`issue('INVALID_VALUE', [], 'Invalid JSON document')`) with `validateTemplateStructure(parsed)`.
   - `apps/web` deletes `src/features/builder/lib/structureImport.ts` and imports directly from `@master-sheet/sheet-engine/structure-editor`.

## Mobile Drag-and-Drop (`apps/mobile`)

- `react-native-gesture-handler@~3.3.0` (`GestureHandlerRootView` in `app/_layout.tsx`, `GestureDetector` + `Gesture.Pan().runOnJS(true)` scoped strictly to the left `GripVertical` drag handle inside `DraggableBuilderList`).
- Scoping pan gestures to the handle ensures vertical `ScrollView` scrolling, row tap-to-drill-down, and inline `TextInput` editing are never blocked; parent `ScrollView` receives `scrollEnabled={!isDragging}` during active drags.
- `computeDragTargetIndex(fromIndex, translationY, itemHeights, gap, count)` calculates target index deterministically from measured `onLayout` heights (default `64px` + `8px` gap).
- Every `BuilderRow` retains accessible `onUp` / `onDown` chevron buttons alongside the drag handle.

## Mobile Raw JSON Import/Export (`MobileJsonModal`)

- Rendered using `BottomSheetModal` from the `Code2` header action in `app/builder.tsx`.
- Segmented `"Exportar"` / `"Importar"` mode toggle:
  - **Export**: Read-only monospace `TextInput` showing `JSON.stringify(structure, null, 2)`, `"Copiar"` (`expo-clipboard` `setStringAsync`), and `"Compartilhar"` (`React Native` `Share.share`).
  - **Import**: Editable monospace `TextInput`, `"Colar"` (`expo-clipboard` `getStringAsync`), and `"Validar e importar"` invoking `parseTemplateStructure(raw)`. Invalid JSON or structure issues display translated messages (`formatIssuePath` + `translate(issueMessageKey(...))`) without mutating the draft. Valid imports call `builder.importStructure(structure)` (which also syncs `draft.system = structure.system`), reset drill-down `level` to `{ kind: 'tabs' }`, close `inspector` and modal, and show a success `Toast`.
