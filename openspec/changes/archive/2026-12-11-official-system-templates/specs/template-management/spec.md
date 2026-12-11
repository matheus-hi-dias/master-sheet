## ADDED Requirements

### Requirement: Official Default System Templates & Idempotent Seeding

The repository SHALL provide validated canonical JSON `TemplateStructure` definitions under `public/templates/` for every non-`custom` system declared in `DEFAULT_SYSTEMS` (`dnd5e`, `vampire_v5`, `tormenta20`, `coc7e`). Every file in `public/templates/*.json` MUST pass `templateStructureSchema`, `validateTemplateStructure`, `validateSheetData(structure, structureDefaultValues(structure))`, and produce finite numeric results for all top-level formulas on defaults. The backend SHALL provide an idempotent seed utility (`apps/api/src/templates/official-templates.ts`) and CLI entrypoint (`apps/api/prisma/seed.ts` invoked via `pnpm --filter @master-sheet/api db:seed`) that upserts the system `Master-Sheet` author and persists each official template with `isOfficial: true` and `isPublic: true` without duplicating rows or changing existing template IDs across repeated runs.

#### Scenario: Automated validation checks all official template files

- **WHEN** the `@master-sheet/sheet-engine` test suite runs `official-templates.test.ts`
- **THEN** every `public/templates/*.json` file passes schema validation, structural validation, default sheet validation, and finite formula evaluation, and all non-`custom` `DEFAULT_SYSTEMS` entries are covered

#### Scenario: Idempotent seed creates and updates official templates cleanly

- **WHEN** `seedOfficialTemplates` executes against an empty database and then executes a second time against the seeded database
- **THEN** the first run creates the `Master-Sheet` author and all four official templates (`isOfficial: true`, `isPublic: true`), and the second run updates those existing template records in place without creating duplicates
