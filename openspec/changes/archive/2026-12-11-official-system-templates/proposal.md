## Why

Master-Sheet currently ships only the D&D 5e canonical JSON structure (`public/templates/dnd5e-template.json`), while `DEFAULT_SYSTEMS` (`@master-sheet/contracts`) declares `vampire_v5`, `tormenta20`, and `coc7e` alongside `dnd5e` (`docs/roadmap.md` § `1.1`). Additionally, there is no automated test validating every `public/templates/*.json` structure against the hardened schema/engine constraints, and no idempotent database seed populating official templates (`isOfficial: true`, `isPublic: true`) into PostgreSQL.

## What Changes

- **Canonical Default System Templates (`public/templates/`):** Add authentic `pt-BR` JSON structures conforming to `TemplateStructure` for `vampire_v5` (`vampire-v5-template.json`), `tormenta20` (`tormenta20-template.json`), and `coc7e` (`coc7e-template.json`) alongside `dnd5e-template.json`.
- **Automated Structure Validation (`packages/sheet-engine`):** Add `packages/sheet-engine/test/official-templates.test.ts` verifying every JSON file in `public/templates/` passes `templateStructureSchema`, `validateTemplateStructure`, `validateSheetData(structure, structureDefaultValues(structure))`, and finite `computeStructureFormulas(structure, defaults)`, and verifying every non-`custom` system in `DEFAULT_SYSTEMS` is represented.
- **Idempotent Official Seed (`apps/api`):** Add `apps/api/src/templates/official-templates.ts`, `apps/api/prisma/seed.ts`, `migrations.seed` in `apps/api/prisma.config.ts`, `db:seed` script in `apps/api/package.json`, `prisma` exclusion in `apps/api/tsconfig.build.json`, unit tests (`official-templates.spec.ts`), and documentation in `apps/api/README.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `template-management`: Require canonical official templates for every non-`custom` default system (`dnd5e`, `vampire_v5`, `tormenta20`, `coc7e`) under `public/templates/`, automated validation against schema/engine rules and bounded defaults, and idempotent official seeding preserving existing template IDs.

## Impact

- `public/templates/`: `vampire-v5-template.json` (new), `tormenta20-template.json` (new), `coc7e-template.json` (new).
- `packages/sheet-engine`: `test/official-templates.test.ts` (new).
- `apps/api`: `src/templates/official-templates.ts` (new), `src/templates/official-templates.spec.ts` (new), `prisma/seed.ts` (new), `prisma.config.ts`, `package.json`, `tsconfig.build.json`, `README.md`.

## Workspace Impact

- `public/templates/`: Canonical static template JSON assets shared as seed inputs and reference DSL fixtures.
- `packages/sheet-engine`: Owns the automated official template contract verification suite running against `@master-sheet/contracts` and `@master-sheet/sheet-engine`.
- `apps/api`: Owns loading, validating, and idempotently upserting official templates (`isOfficial: true`, `isPublic: true`) via Prisma and exposing `pnpm --filter @master-sheet/api db:seed`.
- `packages/contracts`, `packages/ui`, `packages/api-client`, `packages/design-tokens`, `apps/web`, and `apps/mobile` are untouched.
