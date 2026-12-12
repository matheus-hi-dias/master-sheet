## Why

The `Sheet` model exists in Prisma and shared validation/formula primitives are ready in `@master-sheet/sheet-engine`, but no backend persistence or typed API client endpoints exist yet for character sheets. Implementing `sheets-module` (Phase 1 of `docs/roadmap.md`) unblocks real character sheet persistence for Mobile now and enables downstream `tag-management` and `web-sheet-editor` changes.

## What Changes

- **Prisma Schema (`apps/api/prisma/schema.prisma`)**: Keep `character` as the canonical sheet name field on `Sheet` and add `createdAt` (`@default(now())`) and `updatedAt` (`@updatedAt`) timestamps via a new migration.
- **Sheets API (`apps/api`)**: Implement `SheetsModule`, `SheetsController`, and `SheetsService` exposing `POST /sheets`, `GET /sheets` (paginated via `PaginatedResult<SheetSummary>` with `search`, `templateId`, `page`, and `limit`), `GET /sheets/:id`, `PATCH /sheets/:id` (PostgreSQL JSONB merge semantics for `Sheet.data`), and `DELETE /sheets/:id`.
- **Security & Ownership (`apps/api`)**: Enforce `JwtAuthGuard` on all `/sheets` routes, introduce a dedicated `SheetOwnerGuard` that caches the loaded `Sheet` (with `template.structure`) on the request, and verify template accessibility (public or owned) on `POST /sheets`.
- **Validation & Read-Time Formulas (`apps/api`)**: Validate incoming `Sheet.data` with `validateSheetData` from `@master-sheet/sheet-engine/validation`, and compute formula fields read-time via `@master-sheet/sheet-engine/formula`, returning them in a separate `computed: Record<string, number | null>` property without persisting them in `Sheet.data`.
- **Shared Contracts & API Client**: Extend `@master-sheet/contracts` with `createdAt`/`updatedAt` on `sheetSummarySchema`, `createSheetPayloadSchema`, `sheetDetailSchema`, and `listSheetsQuerySchema`; add typed `sheets` endpoints (`endpoints/sheets.ts`) to `@master-sheet/api-client`.
- **Mobile Integration (`apps/mobile`)**: Replace raw `apiClient.request('/sheets...')` calls in `app/(tabs)/index.tsx`, `app/(tabs)/templates.tsx`, and `app/sheets/[id].tsx` with `apiClient.sheets.*`, align `name` to `character` and `updatedAt`, and enable/remove the `SHEETS_ENABLED` feature flag. Web Dashboard & Sheet Editor remain out of scope (deferred to `web-sheet-editor`).
- **Documentation**: Update `docs/api/contracts.md` to move the Sheets Module from _Planned_ to implemented.

## Capabilities

### New Capabilities

- `sheet-management`: Full CRUD lifecycle for user-owned character sheets (`POST /sheets`, `GET /sheets`, `GET /sheets/:id`, `PATCH /sheets/:id`, `DELETE /sheets/:id`), template accessibility checks on instantiation, `SheetOwnerGuard` isolation, and typed `apiClient.sheets.*` transport.

### Modified Capabilities

- `sheet-engine`: Specify that read-time computed formula values are exposed in a dedicated `computed: Record<string, number | null>` field on sheet response DTOs rather than merged into `data`.
- `mobile-dynamic-sheets`: Switch mobile sheet list, instantiation, and detail/editor screens from raw `/sheets` requests and `SHEETS_ENABLED` gating to typed `apiClient.sheets.*` endpoints using canonical `character` and `updatedAt` fields.

## Workspace Impact

- **`packages/contracts`**: Owns the new/updated Zod schemas and inferred domain types (`sheetSummarySchema` timestamps, `createSheetPayloadSchema`, `sheetDetailSchema`, `listSheetsQuerySchema`).
- **`packages/api-client`**: Owns the typed `sheets` HTTP endpoint catalog (`src/endpoints/sheets.ts`) and error/response typing consumed by clients.
- **`packages/sheet-engine`**: Existing owner of `validateSheetData` and `evaluateFormula`; no new domain primitives are duplicated in `apps/api` or `apps/mobile`.
- **`apps/api`**: Owns `SheetsModule`, `SheetsController`, `SheetsService`, DTOs, `SheetOwnerGuard`, and the Prisma migration adding `Sheet` timestamps.
- **`apps/mobile`**: Owns screen-level integration updates in `app/(tabs)/index.tsx`, `app/(tabs)/templates.tsx`, and `app/sheets/[id].tsx` consuming `@master-sheet/api-client` and `@master-sheet/contracts`.
- **Visual tokens / shared UI primitives**: None introduced.

## Impact

- **Database**: Requires a Prisma migration on `Sheet` (`createdAt`, `updatedAt`).
- **API**: Adds 5 authenticated `/sheets` endpoints and a `SheetOwnerGuard`.
- **Packages**: `@master-sheet/contracts` and `@master-sheet/api-client` export new sheet types and client methods.
- **Mobile**: Activates live sheet persistence by removing `SHEETS_ENABLED` gating and aligning sheet item types to `character`.
- **Docs**: Updates `docs/api/contracts.md`.
