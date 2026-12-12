# sheet-engine Specification

## Purpose

Defines the dynamic template/sheet JSON duality, partial `Sheet.data` merge semantics, read-time calculated fields, structural validation parity between backend and clients, and the editing behavior expected of sheet editors (autosave, optimistic updates, rollback).

## Requirements

### Requirement: Dynamic JSON Duality (Template vs Sheet)

A `Template.structure` (JSONB) defines the layout, sectioning, field types, and formulas of a character sheet. A `Sheet.data` (JSONB) stores the values a player actually enters. The system MUST derive dynamic UIs and validation from `structure` and persist only `data`.

#### Scenario: Structure drives the UI and data stores only values

- **WHEN** a sheet is opened for a template
- **THEN** the rendered fields and constraints derive from `Template.structure`, while only the player-entered values are read from and written to `Sheet.data`

### Requirement: Partial Data Updates with JSONB Merge

`Sheet.data` updates MUST support partial `PATCH` semantics, merging only the submitted keys into the existing JSON via PostgreSQL JSONB merge semantics — never performing a full replacement.

#### Scenario: Editing a single attribute

- **WHEN** a client PATCHes `{ "data": { "hp": 42 } }`
- **THEN** only the `hp` key is updated and all other keys inside `data` are preserved.

### Requirement: Calculated Fields (Read-Time Computation)

Formula-based attributes defined by the template MUST be computed by the backend and included in a dedicated `computed: Record<string, number | null>` property on the response DTO without being merged into or persisted as static values in `Sheet.data`.

#### Scenario: Formula value is returned in `computed` and not stored in `data`

- **WHEN** a sheet is created, retrieved, or updated and its template declares a formula field
- **THEN** the response DTO includes the evaluated result (or `null` if evaluation fails) under `computed[fieldId]`, and no static value for that formula field is persisted in or returned inside `Sheet.data`

### Requirement: Structural Validation Parity

The backend MUST validate that a `Sheet.data` payload is structurally compatible with its `Template.structure` before persisting. Frontends MUST run equivalent parity validation client-side before submission rather than trusting the backend alone. The parity rules SHALL be implemented once in the shared domain packages and consumed by the backend and both frontends; independently authored client-side checks are not permitted.

#### Scenario: Server rejects an incompatible payload

- **WHEN** a client submits `Sheet.data` containing a value that conflicts with the template's declared field type or constraints
- **THEN** the API rejects the request with HTTP 400 and returns a structured validation issue identifying the offending field path

#### Scenario: Client blocks submission with the same rule

- **WHEN** a user enters data that conflicts with the template structure in the web or mobile editor
- **THEN** the client prevents submission using the shared validation result and surfaces the issue on the same field path

#### Scenario: Shared validation is the only implementation

- **WHEN** the workspace is inspected for template or sheet structural validation logic
- **THEN** the rules exist only in the shared domain packages and applications compose them without re-declaring constraints

### Requirement: Autosave & Debounce

Sheet editors MUST autosave with debouncing, dispatching React Query mutations without blocking user interaction, and handling conflicts gracefully.

#### Scenario: Rapid edits collapse into one debounced save

- **WHEN** a user makes several quick edits in a sheet editor
- **THEN** the editor dispatches a single debounced mutation once the edits settle, without blocking further input

### Requirement: Optimistic UI & Rollback (Web & Mobile)

Edits MUST apply optimistically in the UI before the API responds. When offline or when a sheet update fails with a retryable transport/server error (`status === 0`, `408`, or `5xx`), the client SHALL persist the coalesced mutation in the shared offline queue (`@master-sheet/api-client`), preserve the optimistic UI state, surface pending/offline sync status with a manual retry control, and reconcile upon reconnection using deterministic exponential backoff. When the request or background sync fails with a non-retryable `4xx` / conflict error, the client MUST immediately dequeue the mutation, roll back to the last server-confirmed state, and surface an error notification. Queued mutations MUST be cleared upon logout or session loss.

#### Scenario: Optimistic update queued offline and reconciled on reconnect

- **WHEN** a user edits a sheet while offline or encountering a transient network/`5xx` error
- **THEN** the optimistic edit remains visible, the coalesced payload is persisted locally in the offline queue, and the client automatically flushes FIFO and reconciles server state when connectivity returns

#### Scenario: Non-retryable 4xx or conflict error rolls back immediately

- **WHEN** a sheet update or background sync attempt receives a `4xx` / conflict response from the API
- **THEN** the mutation is not retained in the offline queue, the UI reverts to the server-confirmed state, and an error notification is displayed

### Requirement: Structure Editing Operations Have One Implementation

Operations that mutate or derive a `TemplateStructure` — creating, renaming, moving, index-reordering, and removing tabs, sections, and fields; collecting fields and identifiers; rewiring field identifiers; computing dependency candidates; and parsing/validating raw JSON template structures (`parseTemplateStructure`) — SHALL be implemented exactly once in `@master-sheet/sheet-engine`. Applications SHALL consume those operations and SHALL NOT maintain local implementations, copies, or forks of them.

#### Scenario: An operation fix reaches both clients

- **WHEN** a defect is fixed in a structure operation, such as an identifier rewire that missed a repeater child or raw JSON template import validation
- **THEN** both the web and mobile builders exhibit the fix without any application-level edit

#### Scenario: Duplicate implementation is rejected

- **WHEN** an application module exports a structure operation that the engine already exports
- **THEN** the duplication is treated as a defect and the local module is deleted

#### Scenario: Operations remain platform-neutral

- **WHEN** the structure-editing module is inspected
- **THEN** it imports only `@master-sheet/contracts` and has no dependency on React, React Native, the DOM, or a server framework

#### Scenario: Applications keep their own editing state

- **WHEN** web and mobile manage selection, focus, or screen flow around the shared operations
- **THEN** that state remains application-local and is not required to be identical, while every structure mutation still goes through the shared operations
