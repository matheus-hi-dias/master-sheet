## Why

`structureOps.ts` is the `formula.ts` of this generation of the codebase: 26 exported symbols of pure, platform-neutral structure manipulation, duplicated across two applications and already diverged.

```
  apps/web/src/features/builder/lib/structureOps.ts      419 lines
  apps/mobile/lib/builder/structureOps.ts                466 lines
  shared export surface                                  26 identical symbols
  divergence                                             mobile-only buildFieldIndex,
                                                          mobile-only FIELD_TYPE_LABELS
```

Two consumers of the same draft machine (`useBuilder`, 325 vs 230 lines) sit on top of it with 18 identically named handlers. A field-operation fix applied on one platform is silently absent on the other.

In the same area, `apps/web/src/features/builder/lib/structureImport.ts` (179 lines) hand-rolls structural validation for the JSON import flow, including its own field-type list and its own depth limit. `openspec/specs/shared-domain-contracts` already forbids exactly this: _"Clients SHALL NOT implement alternative structural validation rules for template or sheet payloads."_ The import path can accept a document the API rejects.

**Depends on:** `p1-fix-agent-context`, `p2-shared-domain-rules` (field metadata and message codes). **Blocks:** `p5`.

## What Changes

- Add a `structure-editor` module to `@master-sheet/sheet-engine` owning the 26 structure operations with their exact current names, so migration is an import swap rather than a rename.
- Migrate `apps/web/src/features/builder/hooks/useBuilder.ts` and delete the web `structureOps.ts`.
- Migrate `apps/mobile/hooks/useBuilder.ts` and delete the mobile `structureOps.ts`.
- Keep `useBuilder` app-local on both platforms (selection and screen flow differ); only the mutation primitives are shared.
- Rebuild the JSON import path on `templateStructureSchema` and `validateTemplateStructure`, mapping shared issue codes to app-local messages; delete the hand-rolled validator.
- Add behavioral parity tests in `sheet-engine` covering every operation before either copy is deleted.
- **BREAKING** (internal): builder imports move from a local module to the shared package.

## Workspace Impact

| concern introduced                                                                 | owning workspace        | notes                                                                  |
| :--------------------------------------------------------------------------------- | :---------------------- | :--------------------------------------------------------------------- |
| structure mutation operations (`addTab`, `moveField`, `rewireFieldId`, …)          | `packages/sheet-engine` | engine already owns structure semantics and validation                 |
| structure import parsing and validation                                            | `packages/sheet-engine` | replaces a hand-rolled validator that violates an existing requirement |
| draft/selection state machine                                                      | each application        | app-local by decision; not shared                                      |
| builder screen components (`StructureCanvas`, `FieldInspectorSheet`, `BuilderRow`) | each application        | feature components stay app-local                                      |

No new package. No token, primitive, or transport concern in this change.

## Capabilities

### New Capabilities

<!-- None. -->

### Modified Capabilities

- `sheet-engine`: adds the requirement that structure editing operations have one shared implementation.
- `shared-domain-contracts`: adds the requirement that the template structure import path uses the shared schema and validation rather than a local validator.

## Impact

- `packages/sheet-engine`: new `src/structure-editor.ts`, exports, and a parity test suite.
- `apps/web`: `features/builder/lib/structureOps.ts` deleted; `hooks/useBuilder.ts`, `lib/structureImport.ts`, `components/JsonModal.tsx` updated.
- `apps/mobile`: `lib/builder/structureOps.ts` deleted; `hooks/useBuilder.ts`, `app/builder.tsx` and builder components updated.
- No API, database, or wire-contract change.
- Risk: the two copies have already diverged, so "which behavior is correct" is a real question for at least `buildFieldIndex` and any label-dependent logic. Parity fixtures must be captured from both implementations before deletion, and differences reviewed individually rather than assumed away.
