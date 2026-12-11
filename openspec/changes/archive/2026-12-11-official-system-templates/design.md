## Context

Phase 1 (`docs/roadmap.md` § `1.1`) delivers out-of-the-box official system templates for `dnd5e`, `vampire_v5`, `tormenta20`, and `coc7e` backed by automated schema/engine validation and an idempotent Prisma seed script.

## Goals / Non-Goals

**Goals:**

- Author complete, playable `pt-BR` JSON structures in `public/templates/` covering `vampire_v5`, `tormenta20`, and `coc7e` (alongside existing `dnd5e-template.json`).
- Keep every template 100% compliant with hardened `0.4` DSL constraints: globally unique IDs across top-level + repeater child fields, depth-1 formulas only, non-empty `select.options` and `repeater.itemSchema`, integer `dots.maxDots` in `1..100` with clamped integer defaults, and numeric defaults inside `[min, max]`.
- Validate all `public/templates/*.json` files automatically in `packages/sheet-engine/test/official-templates.test.ts` (resolving repo root robustly whether executed from source or `dist-test/test/`).
- Implement idempotent seeding via `apps/api/src/templates/official-templates.ts` + `apps/api/prisma/seed.ts`, upserting the system `Master-Sheet` author and matching official templates by `{ isOfficial: true, system }` so existing IDs (and any referencing sheets) are preserved across re-runs.

**Non-Goals:**

- Database schema migrations (the existing `Template.isOfficial`, `Template.isPublic`, `Template.system`, `User`, and `Tag` models already support official templates).
- Modifying runtime `TemplatesController` / `TemplatesService` endpoints.

## Decisions

### 1. Authentic Depth-1 System Templates

- **Vampire V5 (`vampire_v5`):** Uses native `dots` trackers (`maxDots: 5`) for Attributes and Skills, depth-1 formulas for Vitalidade (`attr_stamina + 3`), Força de Vontade (`attr_composure + attr_resolve`), and XP disponível (`max(0, xp_total - xp_spent)`), plus repeaters for Especialidades, Disciplinas, and Vantagens/Defeitos.
- **Tormenta20 (`tormenta20`):** Models Tormenta20 Edição Jogo do Ano direct attribute modifiers (`for`, `des`, `con`, `int`, `sab`, `car`), depth-1 defense (`10 + des + armor_bonus + shield_bonus + defense_other`), half-level (`floor(level / 2)`), trained skills using depth-1 formula (`floor(level / 2) + attr + trained * (2 + floor((level + 1) / 8) * 2)`), spell DC, carrying capacity (`10 + max(0, for) * 2`), and repeaters for ataques, habilidades, magias, e equipamento.
- **Call of Cthulhu 7e (`coc7e`):** Uses percentile stats (`1..99`) with half (`floor(stat / 2)`) formulas, derived HP (`floor((con + siz) / 10)`), starting sanity (`pow`), max sanity (`max(0, 99 - skill_cthulhu_mythos)`), magic points (`floor(pow / 5)`), standard CoC 7e skill base defaults, custom skill repeater with hard/extreme sibling formulas, weapons/gear repeaters, and investigator backstory.

### 2. Automated Validation Walk & Coverage Assertion

- `official-templates.test.ts` walks upward from `__dirname` until it finds `public/templates`, reads every `*.json` file, validates structure via `templateStructureSchema` & `validateTemplateStructure`, validates generated `structureDefaultValues(structure)` via `validateSheetData`, verifies all top-level formulas produce finite numbers via `computeStructureFormulas`, and checks coverage of every non-`custom` system in `DEFAULT_SYSTEMS`.

### 3. Idempotent `findFirst` -> `update`/`create` Seed & Nest Build Layout

- Because `Template` has no unique constraint on `(isOfficial, system)`, `seedOfficialTemplates` looks up `findFirst({ where: { isOfficial: true, system }, select: { id: true } })`, builds a single shared `templateData` object, and calls `update` (resetting normalized tags cleanly) if present or `create` if absent — preserving existing `Template.id` primary keys across re-runs.
- `apps/api/tsconfig.build.json` adds `"prisma"` to `"exclude"` so adding `apps/api/prisma/seed.ts` does not shift TypeScript's `rootDir` away from `src/` (preserving `apps/api/dist/main.js` for `nest start` / `start:prod`).

## Risks / Trade-offs

- [Risk] Formula chaining limitation (depth 1): in `dnd5e`/`tormenta20`/`coc7e`, formula fields cannot reference other formula fields. -> Mitigation: Express every formula directly against raw numeric/checkbox base fields and verify in `official-templates.test.ts`.
