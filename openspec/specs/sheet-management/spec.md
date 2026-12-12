# sheet-management Specification

## Purpose

Defines the character sheet CRUD lifecycle, ownership isolation, template accessibility checks on instantiation, and typed client catalog (`apiClient.sheets.*`).

## Requirements

### Requirement: Sheet Instantiation (`POST /sheets`)

Authenticated users SHALL be able to create a character sheet from an accessible template (either `isPublic: true` or `authorId === currentUser.userId`) by submitting `templateId`, `character` (1–120 characters), and optional initial `data` (defaulting to `{}`). The API MUST validate `data` against the template's `structure` using `validateSheetData` from `@master-sheet/sheet-engine/validation`, strip or reject invalid payloads with HTTP `400` and structured `ISSUE_CODES`, and return HTTP `201` with the created `SheetDetail` (including `computed`).

#### Scenario: Creating a sheet from a public template

- **WHEN** an authenticated user sends `POST /sheets` with a valid public `templateId`, `character: "Aragorn"`, and valid `data`
- **THEN** the API persists the `Sheet` owned by `currentUser.userId` and returns HTTP `201` with the sheet summary, `template`, and `computed` formula values

#### Scenario: Rejecting instantiation from another user's private template

- **WHEN** an authenticated user sends `POST /sheets` referencing a private template owned by another user
- **THEN** the API rejects the request with HTTP `403` (or `404` if non-existent) and does not create a sheet

#### Scenario: Rejecting invalid initial sheet data

- **WHEN** an authenticated user sends `POST /sheets` with `data` violating the template's field constraints
- **THEN** the API rejects the request with HTTP `400` and returns structured validation issues from `validateSheetData`

### Requirement: Paginated Sheet Listing (`GET /sheets`)

Authenticated users SHALL be able to list only their own character sheets via `GET /sheets`, returning a `PaginatedResult<SheetSummary>` (`{ data, meta }`) ordered by `updatedAt DESC`. The endpoint MUST support optional `search` (case-insensitive filter on `character`), `templateId` (exact UUID filter), `page` (1-based, default `1`), and `limit` (default `20`, maximum `100`).

#### Scenario: Listing only the current user's sheets

- **WHEN** an authenticated user requests `GET /sheets`
- **THEN** the API returns HTTP `200` with `{ data, meta }` containing only sheets where `userId === currentUser.userId`, including `character`, `template` summary, `createdAt`, and `updatedAt`

#### Scenario: Filtering sheets by search term and pagination

- **WHEN** an authenticated user requests `GET /sheets?search=gandalf&page=1&limit=10`
- **THEN** the API returns at most 10 sheets belonging to that user whose `character` matches `"gandalf"` case-insensitively, along with accurate `meta` totals

### Requirement: Sheet Retrieval with Ownership Isolation (`GET /sheets/:id`)

Authenticated users SHALL be able to retrieve a single sheet via `GET /sheets/:id` only if they own it (`sheet.userId === currentUser.userId`) and `:id` is a valid UUID (`ParseUUIDPipe` and UUID pre-check in `SheetOwnerGuard` returning HTTP `400` before querying the database). Enforced by `SheetOwnerGuard`, requests for non-existent sheets MUST return HTTP `404` and requests for another user's sheet MUST return HTTP `403`. The response MUST include `SheetDetail` (`id`, `character`, `data`, `computed`, `userId`, `templateId`, `template` with `structure`, `createdAt`, `updatedAt`).

#### Scenario: Owner retrieves sheet detail

- **WHEN** the sheet owner requests `GET /sheets/:id`
- **THEN** the API returns HTTP `200` with the sheet `data`, `template.structure`, and read-time `computed` values

#### Scenario: Non-owner is blocked from reading another user's sheet

- **WHEN** a different authenticated user requests `GET /sheets/:id`
- **THEN** `SheetOwnerGuard` rejects the request with HTTP `403`

#### Scenario: Malformed UUID is rejected before database lookup

- **WHEN** a client requests `GET /sheets/not-a-uuid`, `PATCH /sheets/not-a-uuid`, or `DELETE /sheets/not-a-uuid`
- **THEN** the API rejects the request with HTTP `400` without executing a Prisma sheet query

### Requirement: Partial Sheet Update (`PATCH /sheets/:id`)

Authenticated sheet owners SHALL be able to update `character` and/or partially merge `data` into an existing sheet via `PATCH /sheets/:id` (with UUID validation via `ParseUUIDPipe` and `SheetOwnerGuard`). When `data` is provided, the API MUST validate the merged payload against `template.structure` via `validateSheetData` and persist the validated delta using PostgreSQL JSONB merge semantics inside `$transaction` (including `sweepOrphanTags(tx)` when tags change), refresh `updatedAt`, and return HTTP `200` with the updated `SheetDetail` including recalculated `computed` values.

#### Scenario: Partial data merge preserves existing keys

- **WHEN** the owner sends `PATCH /sheets/:id` with `{ "data": { "hp": 35 } }` on a sheet that already has `{ "hp": 40, "level": 5 }`
- **THEN** `Sheet.data` becomes `{ "hp": 35, "level": 5 }`, `updatedAt` is refreshed, orphan tag cleanup executes atomically in the transaction, and HTTP `200` is returned with updated `computed` values

#### Scenario: Rejecting invalid partial update

- **WHEN** the owner sends `PATCH /sheets/:id` with a `data` value that fails `validateSheetData`
- **THEN** the API returns HTTP `400` with structured validation issues and leaves existing `Sheet.data` unchanged

### Requirement: Sheet Deletion (`DELETE /sheets/:id`)

Authenticated sheet owners SHALL be able to delete their own sheet via `DELETE /sheets/:id`, returning HTTP `204` No Content. Non-owners MUST receive HTTP `403` and missing sheets MUST receive HTTP `404`.

#### Scenario: Owner deletes a sheet

- **WHEN** the owner sends `DELETE /sheets/:id`
- **THEN** the sheet is deleted from the database and the API returns HTTP `204`

### Requirement: Typed Sheets Client Catalog (`@master-sheet/api-client`)

`@master-sheet/api-client` SHALL expose typed `sheets` methods (`list`, `detail`, `create`, `update`, `remove`) backed by `@master-sheet/contracts` schemas (`SheetSummary`, `SheetDetail`, `CreateSheetPayload`, `UpdateSheetPayload`, `ListSheetsQuery`, `PaginatedResult<SheetSummary>`).

#### Scenario: Client consumes typed sheets endpoints

- **WHEN** a client application calls `apiClient.sheets.list()`, `apiClient.sheets.detail(id)`, `apiClient.sheets.create(payload)`, `apiClient.sheets.update(id, payload)`, or `apiClient.sheets.remove(id)`
- **THEN** requests are dispatched with the shared HTTP client and auth/refresh handling, and responses are typed according to `@master-sheet/contracts`

### Requirement: Sheet Tag Persistence and Filtering

`POST /sheets` and `PATCH /sheets/:id` SHALL accept an optional `tags: string[]` (up to 20 tags, each max 32 chars), normalize them with `normalizeTags`, and persist them via Prisma `connectOrCreate` without affecting `Template` tags. `SheetSummary` and `SheetDetail` responses MUST include `tags`. `GET /sheets` MUST support optional `tags` (comma-separated) and `tagMode` (`and` | `or`, defaulting to `or`) query filters, and `PATCH`/`DELETE` MUST sweep orphaned `Tag` records.

#### Scenario: Creating and filtering sheets by private tags

- **WHEN** an authenticated user creates a sheet with `tags: ["Curse of Strahd", "Lv5"]` and requests `GET /sheets?tags=lv5`
- **THEN** the created sheet stores normalized `["curse of strahd", "lv5"]` and appears in the filtered `GET /sheets` result
