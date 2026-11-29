## Context

Two applications own a fork of the same pure module and have already drifted:

```
  web     structureOps.ts  419 lines   26 exports   no buildFieldIndex
  mobile  structureOps.ts  466 lines   27 exports   + buildFieldIndex, + FIELD_TYPE_LABELS
```

`useBuilder` sits on top of each copy with 18 identically named handlers; web additionally has `resolveSelection`/`reconcileSelection`. Both copies already import `validateTemplateStructure` from `sheet-engine`, so the dependency edge that the migration needs is already proven to work.

Separately, `structureImport.ts` re-implements structural validation with its own field-type array and its own `depth > 6` rule, bypassing the engine. `MAX_REPEATER_DEPTH` and `SUPPORTED_FIELD_TYPES` already exist in `contracts`.

## Goals / Non-Goals

**Goals:**

- One implementation of the 26 structure operations, consumed by both builders.
- Delete three local modules (`structureOps.ts` ×2, `structureImport.ts` ×1).
- Make the JSON import path use the same validator the API uses.
- Capture behavioral parity before deleting either copy.

**Non-Goals:**

- Sharing `useBuilder`. Selection, focus, keyboard, and screen flow differ by platform and stay app-local.
- Sharing builder UI components (`StructureCanvas`, `FieldInspectorSheet`, `BuilderRow`, `MetaEditor`).
- Changing any structure operation's semantics.
- Introducing a new package.

## Decisions

### D1 — The module lives in `sheet-engine` as `structure-editor`

`sheet-engine` already owns structure semantics, depends only on `contracts`, and is already imported by both builders for validation. Adding the editing operations there keeps the concept in one package instead of creating a fifth one.

Rejected: `packages/structure-editor`. It would duplicate the dependency edge and split "understand a structure" across two packages.

Rejected: `packages/contracts`. `contracts` is a leaf that must not grow behavioural modules; the engine is the right layer.

### D2 — Export names are preserved verbatim

All 26 symbols keep their current names (`slugify`, `uniqueId`, `isAutoId`, `genId`, `createField`, `addTab`, `rewireFieldId`, `dependencyCandidates`, …). Migration becomes a one-line import swap per consumer, and the diff stays reviewable. Renaming would mix a behavioural refactor into a move.

`validateStructure` — the thin wrapper that maps engine issues to `string[]` — moves too, because both `useBuilder` implementations depend on its exact shape.

### D3 — `NUMERIC_FIELD_TYPES` is imported, not moved again

`p2` already moved field metadata into `contracts`. `structure-editor` imports it from there; it does not re-export it. This keeps one owner per concept.

### D4 — `useBuilder` stays app-local, but loses all mutation logic

The hook keeps its state, selection model, and callbacks, and delegates every mutation to the shared operations. Web retains `resolveSelection`/`reconcileSelection`; mobile retains its simpler flow and its `buildFieldIndex` usage.

Consequence: the 18 handler names remain duplicated by design. That is accepted because they are thin adapters over shared primitives, not domain logic. If they later diverge in behaviour rather than in wiring, that is a signal to revisit.

### D5 — The import path becomes a thin adapter over the shared schema

```
  raw string
     │  JSON.parse
     ▼
  templateStructureSchema.safeParse  →  structural shape
     │
     ▼
  validateTemplateStructure           →  semantic rules (ids, formulas, depth)
     │
     ▼
  ValidationIssue[]  →  app-local message catalog (p2)
```

The local `depth > 6` and field-type array are deleted; limits come from `MAX_NESTING_DEPTH` / `MAX_REPEATER_DEPTH` in `contracts`. The web modal keeps its own presentation and its own messages.

### D6 — Parity fixtures are captured before deletion

For each operation, a fixture is generated from both current implementations over a shared corpus of structures (empty, single tab, nested repeater, formula chain, duplicate ids, invalid references). Differences are enumerated and resolved explicitly — not assumed to be "mobile is newer" or "web is older". `buildFieldIndex` is mobile-only and is kept as an additional export rather than dropped, so mobile loses no capability.

## Risks / Trade-offs

- **Risk: the two copies disagree and the "wrong" one wins silently.** Mitigation: D6 makes every difference an explicit review item; the fixture corpus is committed as a test.
- **Risk: a large mechanical diff hides a behavioural change.** Mitigation: preserve export names (D2), land the move as a separate commit from the import-path change, and keep the fixture suite green at every step.
- **Risk: `sheet-engine` grows a UI-shaped API.** Mitigation: the module stays pure functions over `TemplateStructure`; anything that needs selection, focus, or rendering stays in the app.
- **Trade-off: `useBuilder` remains duplicated.** Accepted by design; `p5` adds an export-surface overlap check so a _new_ duplicated domain module is caught, while deliberately duplicated adapters are baselined.
