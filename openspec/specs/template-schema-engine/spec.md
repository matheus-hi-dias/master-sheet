# template-schema-engine Specification

## Purpose

Defines the standardized JSON template DSL, its server-side validation rules, and sandboxed formula evaluation shared by every client.

## Requirements

### Requirement: Standardized Template DSL Schema

The system SHALL enforce a structured JSON DSL for all template structures, consisting of top-level system metadata, version, and an array of tabs containing sections with configurable grid columns and typed field definitions. `dots` fields SHALL require an integer `maxDots` between `1` and `MAX_DOTS` (`100`) and optional integer `defaultValue` between `0` and `100`, `select` fields SHALL require at least one option, `repeater` fields SHALL require at least one child field in `itemSchema`, `defaultFieldValue` SHALL clamp numeric and dot defaults cleanly within field bounds (`min`/`max`, `[0, maxDots]`), and `validateSheetData` SHALL reject non-integer `dots` values.

#### Scenario: Valid Template Structure Submission

- **WHEN** a user creates or updates a template with valid tabs, sections, and supported field types (`number`, `text`, `textarea`, `dots`, `select`, `checkbox`, `formula`, `repeater`)
- **THEN** the API accepts the payload with HTTP 200/201 and persists the structured JSON

#### Scenario: Invalid Field Type Submission

- **WHEN** a user submits a template structure containing an unknown field type (e.g. `unsupported_type`) or invalid field bounds (`maxDots: 0`, `maxDots: 2.5`, `maxDots: 101`, `options: []`, `itemSchema: []`)
- **THEN** schema validation rejects the request with structured validation issues

### Requirement: Safe Mathematical Formula Evaluation

The system SHALL support formula fields that derive values dynamically from other numeric fields using sandboxed arithmetic and standard math functions (`floor`, `ceil`, `round`, `abs`, `min`, `max`) with strict arity enforcement (`1` argument for unary math functions; `2`–`64` arguments for `min`/`max`), preventing arbitrary code execution. `computeStructureFormulas`, `collectRollableAttributes`, and `structureDefaultValues` SHALL inspect top-level section fields only (`collectTopLevelFields`), while `stripFormulaKeys` SHALL recursively strip computed formula keys from both top-level data and repeater item rows. Formula parsing, dependency resolution, cycle detection, and evaluation SHALL be provided by `@master-sheet/sheet-engine` consumed by the API and both frontends; no application SHALL maintain an independent formula implementation.

#### Scenario: Formula Recalculation on Dependency Change

- **WHEN** a referenced dependency field value changes in the dynamic form
- **THEN** the formula field automatically recalculates its derived value according to its expression

#### Scenario: Circular Dependency Detection

- **WHEN** a template structure defines circular formula dependencies (e.g., A depends on B and B depends on A)
- **THEN** template validation fails with HTTP 400 Bad Request indicating a circular dependency loop

#### Scenario: Identical Result Across Server and Clients

- **WHEN** the same template structure, formula expression, and field values are evaluated on the API, the web app, and the mobile app
- **THEN** all three produce the same numeric result or the same null result for missing dependencies

#### Scenario: No Independent Evaluation Implementation

- **WHEN** the workspace is inspected for formula evaluation code
- **THEN** exactly one implementation exists in the shared engine package and applications only call it

#### Scenario: Invalid Function Arity and Repeater Isolation

- **WHEN** a formula calls `floor()` or `min(1)`, or when a template contains repeater sub-fields alongside top-level fields
- **THEN** parsing rejects invalid arities with `FORMULA_SYNTAX`, top-level `computeStructureFormulas`/`collectRollableAttributes` exclude repeater sub-fields, and `stripFormulaKeys` removes formula keys inside repeater rows without corrupting unrelated top-level keys

### Requirement: Readable, Stable Field Identifiers

Field `id`s SHALL remain the canonical reference used by formula expressions and `dependencies`, and SHALL be stable across template updates to preserve existing `Sheet.data` keys. Template builders SHALL generate human-readable, label-derived field ids (slugified) for new fields, deduplicated within the structure, while preserving externally supplied ids.

#### Scenario: Label-Derived Field Id Generation

- **WHEN** a builder creates a new field labeled "Força"
- **THEN** the generated field `id` is a readable slug of the label (e.g. `forca`), deduplicated with a numeric suffix if it already exists

#### Scenario: Formula References Stay In Sync On Rename

- **WHEN** a builder field's id changes while it is still auto-derived from its label
- **THEN** every formula `dependencies` entry and expression identifier that referenced the old id is rewritten to the new id, and any user-edited (non-auto) id is left untouched

#### Scenario: Non-Numeric Dependency Rejected

- **WHEN** a formula declares a dependency on a non-numeric field (e.g. `text` or `select`)
- **THEN** client-side builder validation flags the dependency as invalid
