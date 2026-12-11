## Context

Master-Sheet already has:

- The `Sheet` model in `apps/api/prisma/schema.prisma` (`id`, `character`, `data`, `userId`, `templateId`, `tags`), without `createdAt` or `updatedAt` timestamps.
- `TemplatesModule` in `apps/api/src/templates/` establishing controller/service/guard/pagination conventions (`JwtAuthGuard`, `TemplateAccessGuard`, `PaginatedResult`).
- `@master-sheet/contracts` (`packages/contracts/src/sheet.ts`, `envelopes.ts`) defining `sheetSummarySchema` (with `character`) and `updateSheetPayloadSchema`.
- `@master-sheet/sheet-engine` (`validation.ts`, `formula.ts`) providing `validateSheetData` and `evaluateFormula`.
- `@master-sheet/api-client` (`src/endpoints/auth.ts`, `templates.ts`) providing typed HTTP endpoints.
- `apps/mobile` (`app/(tabs)/index.tsx`, `app/(tabs)/templates.tsx`, `app/sheets/[id].tsx`) already issuing raw `apiClient.request('/sheets...')` calls behind a `SHEETS_ENABLED` flag while expecting `name` and `updatedAt`.

## Goals / Non-Goals

**Goals:**

- Implement `SheetsModule`, `SheetsController`, and `SheetsService` in `apps/api` with full CRUD (`POST /sheets`, `GET /sheets`, `GET /sheets/:id`, `PATCH /sheets/:id`, `DELETE /sheets/:id`).
- Enforce strict tenant/owner isolation via `JwtAuthGuard` and a dedicated `SheetOwnerGuard`, plus template access verification on `POST /sheets`.
- Validate `Sheet.data` on write (`POST`/`PATCH`) using `validateSheetData` from `@master-sheet/sheet-engine/validation`.
- Compute formula fields read-time using `@master-sheet/sheet-engine/formula` and expose them in `computed: Record<string, number | null>` without persisting them in `Sheet.data`.
- Support PostgreSQL JSONB merge semantics (`||`) on `PATCH /sheets/:id` so partial updates preserve untouched keys.
- Publish typed `sheets` contracts (`@master-sheet/contracts`) and endpoint helpers (`@master-sheet/api-client`), and migrate `apps/mobile` onto them.
- Keep `docs/api/contracts.md` in sync.

**Non-Goals:**

- Tag mutation/filtering endpoints or tag management UI (`tag-management` change).
- Web Dashboard (`FichasPage`) and Web Sheet Editor (`web-sheet-editor` change).
- Offline mutation queueing and sync conflict resolution (`offline-sync` change).

## Decisions

### 1. Canonical `character` field + `createdAt` / `updatedAt` timestamps

- **Decision:** Keep `Sheet.character` as the canonical character name in Prisma and `@master-sheet/contracts`, add `createdAt DateTime @default(now())` and `updatedAt DateTime @updatedAt` to `Sheet`, and align `apps/mobile` to use `character` and `updatedAt`.
- **Rationale:** `schema.prisma` and `packages/contracts/src/sheet.ts` already use `character`. Adding timestamps aligns `Sheet` with `Template` and satisfies mobile list sorting/display without a breaking rename.
- **Alternative considered:** Renaming `character` to `name` in Prisma and contracts — rejected because `character` is already established in the schema, specs, and contracts.

### 2. Separate `computed` map for read-time formula values

- **Decision:** Return `computed: Record<string, number | null>` as a sibling property to `data` on `SheetDetail` (returned by `GET /sheets/:id`, `POST /sheets`, and `PATCH /sheets/:id`), rather than merging computed values into `data`.
- **Rationale:** `openspec/specs/sheet-engine/spec.md` requires that formula fields are never persisted in `Sheet.data`. Keeping `computed` separate prevents clients (such as mobile's `setLocalData(defaults)` + debounced `PATCH { data }`) from accidentally echoing computed values back as user-entered data.
- **Alternative considered:** Merging computed values into `data` on read and stripping them on write — rejected because it blurs the boundary between stored player input and derived state.

### 3. Dedicated `SheetOwnerGuard` with request caching

- **Decision:** Create `SheetOwnerGuard` in `apps/api/src/sheets/guards/sheet-owner.guard.ts` (leaving `apps/api/src/auth/guards/owner.guard.ts` for `Template` intact) and attach the loaded `Sheet` (including `template`) to the Express request, mirroring `TemplateAccessGuard`.
- **Rationale:** `OwnerGuard` currently queries `prisma.template.findUnique` directly. A dedicated `SheetOwnerGuard` avoids coupling template and sheet ownership queries and eliminates a second database round-trip in `SheetsService` for `GET /sheets/:id`, `PATCH /sheets/:id`, and `DELETE /sheets/:id`.
- **Alternative considered:** Parameterizing `OwnerGuard` with `@SetMetadata('resource', 'sheet')` — viable, but a dedicated guard is simpler, more explicit, and consistent with `TemplateAccessGuard`.

### 4. PostgreSQL JSONB merge on `PATCH /sheets/:id`

- **Decision:** Execute `PATCH /sheets/:id` data updates using PostgreSQL JSONB concatenation (`"data" = COALESCE("data", '{}'::jsonb) || $1::jsonb`) inside a Prisma transaction (or `$queryRaw` returning the updated row, followed by `updatedAt` update) rather than Prisma's default JSON replacement.
- **Rationale:** Prisma's standard `update({ data: { data: newData } })` overwrites the entire JSON column, violating the partial JSONB merge requirement in `openspec/specs/sheet-engine/spec.md`. Note: keys explicitly set to `null` or updated at the top level overwrite only those keys, while sibling keys remain untouched.
- **Alternative considered:** Read-modify-write in application memory — rejected because concurrent partial updates could race and clobber sibling keys.

### 5. `GET /sheets` pagination and filtering

- **Decision:** `GET /sheets` returns `PaginatedResult<SheetSummary>` (`{ data, meta }`) filtered strictly by `userId = currentUser.userId`, supporting optional `search` (case-insensitive substring on `character`), `templateId` (UUID), `page` (default `1`), and `limit` (default `20`, max `100`), ordered by `updatedAt DESC`.
- **Rationale:** Matches `GET /templates` pagination conventions and prevents unbounded list payloads.

## Risks / Trade-offs

- **Raw SQL for JSONB merge (`$queryRaw`):** Bypassing Prisma's typed `update` for the `data` merge requires careful parameterization and ensuring `updatedAt` is updated explicitly (`"updatedAt" = NOW()`). → Mitigation: Use Prisma's tagged template `prisma.$queryRaw` (fully parameterized against SQL injection) inside `SheetsService` and cover partial merge + `updatedAt` refresh with unit/integration tests.
- **Formula evaluation errors on stale or partial `Sheet.data`:** A template formula might reference a dependency that is missing or invalid in `Sheet.data`. → Mitigation: Coerce missing numeric dependencies to `0` (matching `toNumber` / `evaluateFormula` conventions in `@master-sheet/sheet-engine`) and map evaluation failures to `null` in `computed` so reads never crash with `500`.
- **Template deletion / `Sheet` cascade:** `TemplatesService.remove` already returns `409` when sheets depend on a template; `DELETE /sheets/:id` removes only the `Sheet` (and its join-table tag links), freeing the template if it was the last dependent sheet.

## Migration Plan

1. Add `createdAt` and `updatedAt` to `Sheet` in `apps/api/prisma/schema.prisma` and run `pnpm --filter @master-sheet/api exec prisma migrate dev --name add_sheet_timestamps`.
2. Update `@master-sheet/contracts` and `@master-sheet/api-client` first so `apps/api` and `apps/mobile` consume the shared types.
3. Implement `SheetsModule` in `apps/api` and update `docs/api/contracts.md`.
4. Migrate `apps/mobile` screens to `apiClient.sheets.*` and remove `SHEETS_ENABLED` gating.
5. Rollback: revert the Prisma migration if needed; `SheetsModule` is additive and does not alter `AuthModule` or `TemplatesModule`.
