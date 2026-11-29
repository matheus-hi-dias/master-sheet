# Master-Sheet Roadmap

This document tracks the planned phases, dependencies, and deferred items for Master-Sheet. It replaces the `pN-` directory prefix convention for OpenSpec changes: changes under `openspec/changes/` use descriptive kebab-case names, while sequencing and cross-change dependencies live here.

For current system contracts, see [`openspec/specs/`](../openspec/specs/) and [`docs/api/contracts.md`](api/contracts.md).

## Current Baseline (Delivered)

- **Auth & Security:** JWT access/refresh rotation, HttpOnly cookie (web) + SecureStore (mobile), email verification, password reset, login lockout, and consolidated API rate limiting.
- **Templates:** `TemplatesModule` on the API, Web Template Hub & two-pane visual builder, Mobile Template Gallery & creator-lite builder.
- **Shared Packages:** `@master-sheet/contracts`, `@master-sheet/sheet-engine` (formula parser/evaluator, dependency graph, structure editor, validation), `@master-sheet/design-tokens`, `@master-sheet/ui`, and `@master-sheet/api-client`.
- **Toolchain & Guardrails:** Turborepo + `pnpm` workspace boundaries, export-overlap checks, code-duplication baselines, and design-system drift checks.

## Planned Phases

### 1. Sheets API & Client Catalog (`sheets-module`)

**Status:** Next up (blocks web and mobile sheet persistence).

- **API (`apps/api`):** Implement `SheetsModule`, `SheetsController`, and `SheetsService` for the `Sheet` Prisma model (`POST /sheets`, `GET /sheets`, `GET /sheets/:id`, `PATCH /sheets/:id` with PostgreSQL JSONB merge semantics, `DELETE /sheets/:id`).
- **Validation & Security:** Enforce `JwtAuthGuard` and `OwnerGuard` on all sheet routes, validate `Sheet.data` with `validateSheetData` from `@master-sheet/sheet-engine/validation`, and compute read-time calculated fields.
- **Client (`packages/api-client`):** Add typed `sheets` endpoints to the endpoint catalog and replace raw `apiClient.request('/sheets...')` calls in `apps/mobile`.
- **Docs:** Update `docs/api/contracts.md` (moving the Sheets Module from _Planned_ to implemented) and verify against `openspec/specs/sheet-engine/spec.md`.

### 2. Dual-Scope Tag Management (`tag-management`)

**Depends on:** Sheets API & Client Catalog.

- **API (`apps/api`):** Implement `TagsModule` / `TagsController` and Prisma `connectOrCreate` persistence with `.toLowerCase().trim()` normalization.
- **Scope Isolation:** Keep global `Template` tags read-only for general users while allowing private, user-scoped `Sheet` tags that do not affect templates or other users' sheets.
- **Clients (`packages/api-client`, `apps/web`, `apps/mobile`):** Add tag endpoints to the catalog and build the tag management UI per `docs/screens/tags.md` and `openspec/specs/tag-management/spec.md`.

### 3. Web Dashboard & Sheet Editor (`web-sheet-editor`)

**Depends on:** Sheets API & Client Catalog.

- **Dashboard (`apps/web`):** Connect `FichasPage` (`apps/web/src/features/dashboard/pages/Dashboard.tsx`) to `GET /sheets` via React Query, with character cards and quick actions (open, duplicate, delete).
- **Sheet Editor (`apps/web`):** Add a dedicated sheet editor route consuming `DynamicFormMapper`, autosave, optimistic UI updates, and automatic rollback on error per `docs/screens/editor.md` and `openspec/specs/sheet-engine/spec.md`.

### 4. Offline-First Resilience & Sync (`offline-sync`)

**Depends on:** Web Dashboard & Sheet Editor, Mobile Sheet screens.

- **Queue & Retry:** Add offline mutation queueing and retry policies beyond the current single post-refresh retry in `@master-sheet/api-client`.
- **UX:** Surface network/sync status indicators and conflict/rollback handling across Web and Mobile per `docs/screens/offline.md`.

### 5. Mobile Builder Parity (`mobile-builder-parity`)

- Bring deferred desktop builder capabilities to `apps/mobile`: drag-and-drop field/section reordering, raw JSON import/export, and multi-tab interactive preview.

## Engineering & Infrastructure Backlog

Items intentionally deferred from earlier architectural changes and available to schedule independently:

- **Visual Regression / Storybook:** Automated visual regression pipeline for `@master-sheet/ui` primitives.
- **Generated API Types:** OpenAPI/Swagger schema generation instead of the hand-written `@master-sheet/api-client` catalog.
- **Full i18n System:** Runtime locale switching, pluralization, and full app translation beyond the current shared `pt-BR` message catalog.
- **Distributed Rate Limiting:** Redis-backed `@nestjs/throttler` store when scaling the API beyond a single instance.

## Long-Term Vision (Out of Current Scope)

- Real-time multiplayer synchronization and collaborative sheet editing (WebSockets / CRDTs).
- Automated third-party PDF-to-template OCR parsing.
- Marketplace payment processing for premium templates.
- In-app community publish/approval and moderation workflows for crowd-sourced templates.
