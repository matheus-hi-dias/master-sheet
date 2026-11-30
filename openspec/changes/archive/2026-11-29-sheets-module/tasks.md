## 1. Database & Prisma Schema

- [x] 1.1 Add `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt` to the `Sheet` model in `apps/api/prisma/schema.prisma` (keeping `character` as the canonical field name)
- [x] 1.2 Generate and apply the Prisma migration via `pnpm --filter @master-sheet/api exec prisma migrate dev --name add_sheet_timestamps`

## 2. Shared Contracts & API Client

- [x] 2.1 Update `sheetSummarySchema` in `packages/contracts/src/sheet.ts` to include `createdAt`, `updatedAt`, and optional `template` summary metadata (`id`, `name`, `system`)
- [x] 2.2 Add `createSheetPayloadSchema`, `sheetDetailSchema` (including `computed: z.record(z.string(), z.number().nullable())` and `template.structure`), and `listSheetsQuerySchema` in `packages/contracts/src/envelopes.ts` (and update `updateSheetPayloadSchema` to allow optional `character`)
- [x] 2.3 Export all new sheet schemas and types from `packages/contracts/src/index.ts` and add unit tests for schema parsing
- [x] 2.4 Create `packages/api-client/src/endpoints/sheets.ts` with typed `list`, `detail`, `create`, `update`, and `remove` methods, register `sheets` on the client in `packages/api-client/src/client.ts` and `index.ts`, and add endpoint tests

## 3. Sheets API Module (`apps/api`)

- [x] 3.1 Create `SheetOwnerGuard` in `apps/api/src/sheets/guards/sheet-owner.guard.ts` to enforce `sheet.userId === currentUser.userId` (`404` if missing, `403` if non-owner) and attach the loaded `Sheet` (+ `template`) to the request
- [x] 3.2 Create DTOs (`CreateSheetDto`, `UpdateSheetDto`, `ListSheetsQueryDto`) in `apps/api/src/sheets/dto/` with `class-validator` constraints matching `@master-sheet/contracts`
- [x] 3.3 Implement `SheetsService` in `apps/api/src/sheets/sheets.service.ts` with:
  - `create`: verify template exists and is accessible (`isPublic` or `authorId === userId`), validate `data` with `validateSheetData` from `@master-sheet/sheet-engine/validation`, persist `Sheet`, and return `SheetDetail` with `computed`
  - `findAll`: return `PaginatedResult<SheetSummary>` filtered by `userId`, supporting `search` (`character`), `templateId`, `page`, and `limit` (max 100), ordered by `updatedAt DESC`
  - `findOne`: compute read-time formula fields via `@master-sheet/sheet-engine/formula` into `computed` without mutating `Sheet.data`
  - `update`: validate incoming `data` against `template.structure` via `validateSheetData`, perform PostgreSQL JSONB merge (`COALESCE("data", '{}'::jsonb) || $1::jsonb`) and refresh `updatedAt`, then return `SheetDetail` with recalculated `computed`
  - `remove`: delete the owned `Sheet`
- [x] 3.4 Implement `SheetsController` (`@UseGuards(JwtAuthGuard)`, Swagger decorators, `201` on `POST`, `204` on `DELETE`, `SheetOwnerGuard` on `:id` routes) and `SheetsModule`, and register `SheetsModule` in `apps/api/src/app.module.ts`
- [x] 3.5 Add unit and controller/e2e tests for `SheetsService`, `SheetsController`, and `SheetOwnerGuard` covering ownership isolation, template access checks, `validateSheetData` 400 issues, partial JSONB merge preservation, and read-time `computed` values

## 4. Mobile Integration (`apps/mobile`)

- [x] 4.1 Replace raw `apiClient.request('/sheets...')` calls in `apps/mobile/app/(tabs)/index.tsx`, `apps/mobile/app/(tabs)/templates.tsx`, and `apps/mobile/app/sheets/[id].tsx` with `apiClient.sheets.list`, `apiClient.sheets.create`, `apiClient.sheets.detail`, and `apiClient.sheets.update`
- [x] 4.2 Align mobile sheet UI models and displays to canonical `character` and `updatedAt` fields and remove/enable the `SHEETS_ENABLED` gating flag

## 5. Documentation & Verification

- [x] 5.1 Update `docs/api/contracts.md` to move the Sheets Module from *Planned* to implemented, documenting all 5 routes, DTOs, guards, and `computed` response contract
- [x] 5.2 Run workspace tests and `pnpm verify:invariants` (`verify:workspace`, `test:scripts`, `verify:instructions`, `check:export-overlap`, `check:duplication`) and confirm all pass
