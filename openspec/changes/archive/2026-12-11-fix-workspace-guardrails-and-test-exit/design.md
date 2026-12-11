## Context

On `feat/sheets-module` (PR #9 targeting `develop`), local invariants and GitHub Actions CI are blocked by four focused issues:

1. `.github/actions/setup/action.yml` defaults to Node `20`, while `expo@58.1.1` in `apps/mobile` declares `engines.node: ^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`. Because `.npmrc` sets `engine-strict=true`, `pnpm install --frozen-lockfile` fails immediately with `ERR_PNPM_UNSUPPORTED_ENGINE`.
2. `pnpm check:duplication` reports an unbaselined clone (`2072080e587b`, 8 lines / 44 tokens) between `apps/mobile/components/TemplateFilterMenu.tsx` and `apps/mobile/components/builder/FieldInspectorSheet.tsx` for the React Native `<Modal transparent>` bottom-sheet header + `<ScrollView>` wrapper.
3. `apps/mobile` Jest runs exit with `"Jest did not exit one second after the test run has completed"` because `tag-picker-input.test.tsx` leaves a `QueryClient` with default 5-minute `gcTime` un-cleared and async `tags.list` promises settling after assertions, and `template-filter-menu.test.tsx` tests 1 and 5 do not wait for `mockTagsList` to settle before finishing.
4. `apps/web/src/features/auth/pages/EmailVerified.tsx` calls `console.log('analytics:event', ...)` unconditionally in the render body.

Additionally, `scripts/verify-instructions.mjs` already enforces the anti-`docs/superpowers/` rule, which should be reflected in the `monorepo-toolchain` capability spec.

## Goals / Non-Goals

**Goals:**

- Align CI (`node-version: '22'`), root `package.json` `engines.node`, `README.md`, and `monorepo-toolchain` spec with Expo 58's Node `>=22.13.0` requirement.
- Eliminate clone `2072080e587b` by extracting `apps/mobile/components/BottomSheetModal.tsx` without relaxing `scripts/duplication.baseline.json`.
- Make `@master-sheet/mobile` Jest exit cleanly without open-handle warnings.
- Remove the render-body `console.log` in `EmailVerified.tsx`.
- Merge PR #9 into `develop` after local and GitHub CI gates pass.

**Non-Goals:**

- Fixing Web or Mobile UI layering/editor bugs slated for `0.2` and `0.3`.
- Changing API or shared engine behavior slated for `0.4`.

## Decisions

1. **Node 22 in CI and `package.json` (`^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`):**
   - Matches `expo@58.1.1`'s exact `engines.node` declaration so `engine-strict=true` passes both locally (Node 24 LTS) and in CI (Node 22 LTS) without dropping support for Node 24/26+.
   - _Alternative considered:_ loosening `engine-strict=false` in `.npmrc` — rejected because it hides environment mismatches until build/runtime.
2. **Extract `apps/mobile/components/BottomSheetModal.tsx` inside `apps/mobile`:**
   - The duplicated shell uses React Native `<Modal>`, `<Pressable>`, `<ScrollView>`, and NativeWind layout classes — it is mobile-only and not a platform-neutral UI primitive for `packages/ui`.
   - Exposes `headerLeft`, optional `showHandle`, `backdropTestID`/`closeTestID`/accessibility props, `onClose` vs `onCloseButtonPress` (or unified callback customization via `onRequestClose`/`onClosePress`), `scrollContentContainerStyle`, `keyboardShouldPersistTaps`, and `footer` so both `TemplateFilterMenu` and `FieldInspectorSheet` preserve exact behavior and testIDs.
3. **Clean QueryClient lifecycle in Mobile Jest tests:**
   - Set `gcTime: 0` on test `QueryClient` instances, call `cleanup()` + `activeQueryClient?.clear()` in `afterEach`, and `await waitFor(...)` on mounted `apiClient.tags.list` queries before test completion.

## Risks / Trade-offs

- **Risk:** Refactoring `TemplateFilterMenu` or `FieldInspectorSheet` around `BottomSheetModal` could alter `hitSlop`, `accessibilityLabel`, `testID`, or `FieldInspectorSheet`'s `setChildIndex(null)` reset when pressing `X`. → **Mitigation:** Preserve every prop/testID explicitly and run `apps/mobile` Jest + lint + typecheck.
- **Risk:** Updating `engines.node` could block contributors on Node 20. → **Mitigation:** Expo 58 already blocks Node 20 on `pnpm install` because of `engine-strict=true`; updating root `package.json` and `README.md` makes the real requirement explicit.
