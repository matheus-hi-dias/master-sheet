## 1. Capture parity before moving anything

- [ ] 1.1 Build a fixture corpus of `TemplateStructure` values (empty, single tab, nested repeater, formula chain, duplicate ids, dangling references).
- [ ] 1.2 Record the output of every operation from the web copy against the corpus.
- [ ] 1.3 Record the output of every operation from the mobile copy against the corpus.
- [ ] 1.4 Diff the two recordings and list every behavioural difference for explicit resolution.
- [ ] 1.5 Decide, per difference, which behavior is correct and record the decision in the change notes.

## 2. Structure editing module in sheet-engine

- [ ] 2.1 Add `packages/sheet-engine/src/structure-editor.ts` with the 26 operations using their current names.
- [ ] 2.2 Import `NUMERIC_FIELD_TYPES` and the structure limits from `@master-sheet/contracts`; re-declare nothing.
- [ ] 2.3 Add `buildFieldIndex` (mobile-only today) as an additional export so no platform loses capability.
- [ ] 2.4 Export the module from the package entry point and from `@master-sheet/sheet-engine/structure-editor`.
- [ ] 2.5 Add the parity suite from step 1 as `structure-editor.spec.ts` and confirm it passes.
- [ ] 2.6 Confirm the module has no React, React Native, DOM, or server-framework import.

## 3. Migrate web

- [ ] 3.1 Point `apps/web/src/features/builder/hooks/useBuilder.ts` at the shared module.
- [ ] 3.2 Update every other web importer of `../lib/structureOps`.
- [ ] 3.3 Delete `apps/web/src/features/builder/lib/structureOps.ts`.
- [ ] 3.4 Delete or relocate `apps/web/src/features/builder/lib/__tests__/structureOps.test.ts` so the assertions live with the shared module.

## 4. Migrate mobile

- [ ] 4.1 Point `apps/mobile/hooks/useBuilder.ts` and `apps/mobile/app/builder.tsx` at the shared module.
- [ ] 4.2 Update builder components that imported the local module.
- [ ] 4.3 Delete `apps/mobile/lib/builder/structureOps.ts`.

## 5. Import path uses shared validation

- [ ] 5.1 Rewrite `apps/web/src/features/builder/lib/structureImport.ts` as a thin adapter over `templateStructureSchema` and `validateTemplateStructure`.
- [ ] 5.2 Remove the local `FIELD_TYPES` array and the local `depth > 6` rule; use the shared limits.
- [ ] 5.3 Update `apps/web/src/features/builder/components/JsonModal.tsx` to render shared issue codes through the app catalog.
- [ ] 5.4 Add a test asserting the import path rejects a document the API also rejects, and accepts one it accepts.

## 6. Validation

- [ ] 6.1 Run `pnpm check-types`, `pnpm lint`, and `pnpm test` for web, mobile, and `sheet-engine`.
- [ ] 6.2 Run `pnpm verify:workspace` and `pnpm verify:instructions`.
- [ ] 6.3 Confirm no module outside `packages/` exports a structure operation (manual grep until `p5` automates it).
- [ ] 6.4 Run `openspec validate p3-shared-structure-editor --strict`.
