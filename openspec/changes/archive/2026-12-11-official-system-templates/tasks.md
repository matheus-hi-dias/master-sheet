## Tasks

- [x] 1. Create canonical `pt-BR` template structures in `public/templates/vampire-v5-template.json`, `public/templates/tormenta20-template.json`, and `public/templates/coc7e-template.json` alongside `public/templates/dnd5e-template.json`.
- [x] 2. Add `packages/sheet-engine/test/official-templates.test.ts` validating all `public/templates/*.json` files against `templateStructureSchema`, `validateTemplateStructure`, `validateSheetData` defaults, finite `computeStructureFormulas`, and `DEFAULT_SYSTEMS` coverage.
- [x] 3. Implement `apps/api/src/templates/official-templates.ts`, `apps/api/prisma/seed.ts`, and `apps/api/src/templates/official-templates.spec.ts` for idempotent seeding of official templates (`isOfficial: true`, `isPublic: true`) and normalized global tags.
- [x] 4. Configure `apps/api/prisma.config.ts` (`migrations.seed`), `apps/api/package.json` (`db:seed`), `apps/api/tsconfig.build.json` (`exclude: [..., "prisma", ...]`), and document `db:seed` in `apps/api/README.md`.
- [x] 5. Run full verification (`pnpm format`, `sheet-engine` check-types/test, `api` build + `dist/main.js` check + check-types/lint/test, `format:check`, `verify:invariants`, `openspec validate --strict`).
