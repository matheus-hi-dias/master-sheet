## MODIFIED Requirements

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
