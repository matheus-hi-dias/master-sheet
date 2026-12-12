## Why

PR #9 (`feat/sheets-module` targeting `develop`) is currently blocked in GitHub Actions and local invariants: `.github/actions/setup/action.yml` still defaults to Node 20 while `expo@58.1.1` requires Node `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`, `pnpm check:duplication` fails on an unbaselined copy-paste clone between `FieldInspectorSheet.tsx` and `TemplateFilterMenu.tsx`, mobile Jest tests hang at exit due to open `QueryClient` timers, and `EmailVerified.tsx` logs to the console inside its render body.

## What Changes

- Update the CI setup action and root `engines.node` constraint (plus `README.md` prerequisite docs) from Node 20 to the Expo 58-compatible Node 22+ range (`^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`).
- Extract a shared React Native `BottomSheetModal` component inside `apps/mobile/components/` and refactor `TemplateFilterMenu.tsx` and `FieldInspectorSheet.tsx` to use it, eliminating clone `2072080e587b` without adding a duplication baseline exception.
- Clean up React Query GC timers and unmount lifecycle in `apps/mobile/__tests__/tag-picker-input.test.tsx` and `apps/mobile/__tests__/template-filter-menu.test.tsx` so Jest exits promptly without open handles.
- Remove the render-body `console.log` placeholder in `apps/web/src/features/auth/pages/EmailVerified.tsx`.
- Document the `docs/superpowers/` prohibition enforced by `scripts/verify-instructions.mjs` in the `monorepo-toolchain` capability spec.

## Capabilities

### New Capabilities

### Modified Capabilities

- `monorepo-toolchain`: Update `Enforced Runtime Range` to `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0` (matching Expo 58 and CI Node 22) and add the `docs/superpowers/` prohibition scenario under `Agent Instruction Layer Is Authoritative`.

## Workspace Impact

This change introduces no cross-platform domain rules, field or schema metadata, visual tokens, shared UI primitives, transport concerns, or cross-platform helpers. `BottomSheetModal` is a React Native `Modal`-specific shell scoped exclusively to `apps/mobile/components/BottomSheetModal.tsx`; CI setup, test timer cleanup, and the `EmailVerified` render fix are toolchain and single-application concerns.

## Impact

- `.github/actions/setup/action.yml`, `package.json`, `README.md`
- `apps/mobile/components/BottomSheetModal.tsx`, `apps/mobile/components/TemplateFilterMenu.tsx`, `apps/mobile/components/builder/FieldInspectorSheet.tsx`
- `apps/mobile/__tests__/tag-picker-input.test.tsx`, `apps/mobile/__tests__/template-filter-menu.test.tsx`
- `apps/web/src/features/auth/pages/EmailVerified.tsx`
- `openspec/specs/monorepo-toolchain/spec.md`
