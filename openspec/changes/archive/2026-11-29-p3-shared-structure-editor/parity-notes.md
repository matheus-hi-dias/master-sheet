# Parity Notes — p3-shared-structure-editor

## Fixture Corpus

The following `TemplateStructure` fixtures were used to compare both implementations:

1. **Empty structure**: `{ system: 'dnd5e', version: 1, tabs: [] }`
2. **Single tab**: one tab, one section, one `number` field
3. **Nested repeater**: a `repeater` field with a `formula` child referencing a sibling `number` field
4. **Formula chain**: two `number` fields + one `formula` depending on both
5. **Duplicate ids**: two fields sharing the same `id`
6. **Dangling reference**: a `formula` field whose `dependencies` reference a non-existent field id

## Operation Comparison

| Operation              | Web behaviour                                                    | Mobile behaviour                                                                                                 | Divergence?           |
| ---------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------- |
| `slugify`              | Identical                                                        | Identical                                                                                                        | No                    |
| `uniqueId`             | Identical                                                        | Identical                                                                                                        | No                    |
| `isAutoId`             | Identical                                                        | Identical                                                                                                        | No                    |
| `genId`                | Identical                                                        | Identical                                                                                                        | No                    |
| `createField`          | Uses hardcoded English labels (`DEFAULT_LABELS`)                 | Uses `translate(fieldTypeMessageKey(type))` → Portuguese                                                         | **YES**               |
| `createSection`        | English title "New section"                                      | Portuguese title "Nova seção"                                                                                    | **YES**               |
| `createTab`            | English label "New tab"                                          | Portuguese label "Nova aba"                                                                                      | **YES**               |
| `addTab`               | Via internal `updateTabs` helper                                 | Inline spread                                                                                                    | No (same semantics)   |
| `renameTab`            | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `removeTab`            | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `moveTab`              | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `addSection`           | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `patchSection`         | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `removeSection`        | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `moveSection`          | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `addField`             | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `replaceField`         | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `removeField`          | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `moveField`            | Via `updateTabs`                                                 | Inline spread                                                                                                    | No                    |
| `collectAllFields`     | Identical                                                        | Identical                                                                                                        | No                    |
| `collectAllIds`        | Identical                                                        | Identical                                                                                                        | No                    |
| `fieldLabelMap`        | Identical                                                        | Identical                                                                                                        | No                    |
| `rewireFieldId`        | Identical                                                        | Identical                                                                                                        | No                    |
| `dependencyCandidates` | Top-level fields only                                            | Top-level fields only                                                                                            | No                    |
| `validateStructure`    | Returns translated `string[]`; wraps `validateTemplateStructure` | Returns translated `string[]`; wraps `validateTemplateStructure` + **adds an empty-repeater `itemSchema` guard** | **YES**               |
| `buildFieldIndex`      | **Not present**                                                  | Returns `Map<fieldId, {tab, section}>`                                                                           | **YES (mobile-only)** |

## Decisions per Divergence

### D-PARITY-1 — `createField` label language

**Web**: uses a local `DEFAULT_LABELS` map with English labels.  
**Mobile**: uses `translate(fieldTypeMessageKey(type))` to produce Portuguese labels.

**Decision**: The shared `createField` uses **neutral English defaults** drawn from a `FIELD_DEFAULT_LABELS` constant. Labels are UI text and their language is an application/locale concern, not an engine concern. Mobile's `useBuilder` may override the label after calling `createField` if locale-specific labels are needed, but the engine must not embed a translation call.

### D-PARITY-2 — `createSection` / `createTab` default titles/labels

Same reasoning as D-PARITY-1. Shared module uses English: "New section", "New tab". App can relabel after creation.

### D-PARITY-3 — `validateStructure` return type and extra mobile guard

**Web**: `validateStructure(structure): string[]` — maps `ValidationIssue` codes to translated strings via `translate(issueMessageKey(code))`.  
**Mobile**: same, but also appends a Portuguese hardcoded error string for every repeater with an empty `itemSchema`.

**Decision**:

- The shared `validateStructure` returns **`ValidationIssue[]`** (structured, platform-neutral). It wraps `validateTemplateStructure` and returns the issues directly — no translation.
- Each app's `useBuilder` translates issues to strings via `issueMessageKey` + its own `translate` function. This aligns with spec D5 and `shared-domain-contracts` spec requirement "shared issue codes, app renders its own message."
- The mobile empty-repeater guard is **dropped from the shared module** — it was a local UX constraint not enforced by the API schema. Mobile `useBuilder` may add it back locally if desired.
- Both `TemplateBuilder.tsx` (web) and mobile `useBuilder` are updated to do the translation step after calling `validateStructure`.

### D-PARITY-4 — `buildFieldIndex` (mobile-only)

**Decision**: Added as an additional export of the shared module per D6, so mobile loses no capability.
