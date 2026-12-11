## 1. CI & Node Runtime Alignment

- [x] 1.1 Update `.github/actions/setup/action.yml` default `node-version` from `'20'` to `'22'`.
- [x] 1.2 Update `package.json` `engines.node` and `README.md` prerequisites to `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0` (matching `expo@58.1.1`).

## 2. Eliminate Mobile Duplication Clone (`2072080e587b`)

- [x] 2.1 Extract `apps/mobile/components/BottomSheetModal.tsx` encapsulating the shared React Native bottom-sheet `<Modal>` backdrop, header, close button, `<ScrollView>`, and optional footer.
- [x] 2.2 Refactor `apps/mobile/components/TemplateFilterMenu.tsx` and `apps/mobile/components/builder/FieldInspectorSheet.tsx` to use `BottomSheetModal` while preserving all existing testIDs, accessibility labels, `hitSlop`, and close behavior.
- [x] 2.3 Verify `pnpm check:duplication` passes with 0 unbaselined clones.

## 3. Clean Up Mobile Jest Open Handles & Web Render Log

- [x] 3.1 Update `apps/mobile/__tests__/tag-picker-input.test.tsx` and `apps/mobile/__tests__/template-filter-menu.test.tsx` to configure `gcTime: 0`, call `cleanup()` + `QueryClient.clear()` in `afterEach`, and await initial `tags.list` queries before test completion so Jest exits cleanly without open handles.
- [x] 3.2 Remove the render-body `console.log` placeholder from `apps/web/src/features/auth/pages/EmailVerified.tsx`.

## 4. Verification, Sync & Merge

- [x] 4.1 Revert any spurious LF/CRLF diff in `packages/design-tokens/generated`, run Prettier across modified files + `pnpm format:check`, `pnpm verify:invariants`, `pnpm verify:design-system`, and impacted workspace `check-types`, `lint`, and `test` suites.
- [x] 4.2 Sync `monorepo-toolchain` delta spec into `openspec/specs/monorepo-toolchain/spec.md`, archive the change, update `docs/roadmap.md`, push `feat/sheets-module`, verify all GitHub Actions CI checks pass on PR #9, and merge PR #9 into `develop`.
