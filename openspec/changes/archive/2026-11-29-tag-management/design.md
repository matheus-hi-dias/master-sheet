## Context

`Tag` already exists in `apps/api/prisma/schema.prisma` with N:N relations to both `Template` and `Sheet`. `TemplatesService` already normalizes tags (`.toLowerCase().trim()`), persists via `connectOrCreate`, sweeps orphaned tags, and filters templates with `?tags=a,b` (`OR` semantics). However:

- `SheetsService` does not yet persist, return, or filter `Sheet.tags`.
- No `TagsModule` (`GET /tags`) exists for scope-isolated autocomplete.
- `AND` vs `OR` tag filtering is not supported.
- Mobile and Web lack scope-aware tag autocomplete/management UIs per `docs/screens/tags.md`.

## Goals / Non-Goals

**Goals:**

- Centralize `normalizeTagName` and `normalizeTags` in `@master-sheet/contracts` so API, Web, and Mobile share one canonical normalization rule.
- Expose `GET /tags?scope=template|sheet&search=...` via `TagsModule` with strict tenant/scope isolation.
- Support `tags` persistence on `POST /sheets` and `PATCH /sheets/:id`, `tags` on `SheetSummary`/`SheetDetail`, and orphan sweeping on `PATCH`/`DELETE`.
- Support `tagMode=and|or` (default `or`) on both `GET /templates` and `GET /sheets`.
- Implement `SheetTagsModal` + sheet tag filtering in `apps/mobile`, and `TagAutocomplete` + `AND`/`OR` toggle in `apps/web` (`BuilderHeader.tsx` and `TemplatesHub.tsx`).

**Non-Goals:**

- Web Dashboard (`FichasPage`) and Web Sheet Editor (`web-sheet-editor` change, which follows immediately and will consume `TagAutocomplete` with `scope="sheet"`).
- Breaking changes to the Prisma `Tag` schema (no migration needed).

## Decisions

### 1. Shared `normalizeTagName` & `normalizeTags` in `@master-sheet/contracts`

- **Decision:** Export `normalizeTagName(raw: string): string` (`.toLowerCase().trim()`) and `normalizeTags(tags?: readonly string[]): string[]` from `packages/contracts/src/sheet.ts`.
- **Rationale:** `AGENTS.md` and `check:duplication` require platform-neutral domain rules consumed by multiple workspaces to live in `packages/`. Replacing `TemplatesService`'s private `normalizeTags` avoids duplication across `TemplatesService`, `SheetsService`, Web, and Mobile.

### 2. Scope-Isolated Discovery via `GET /tags`

- **Decision:** Add `TagsModule` with `GET /tags` protected by `JwtAuthGuard`, requiring `scope` (`'template' | 'sheet'`) and optional `search`.
  - `scope === 'template'`: returns tags linked to templates where `isPublic: true` OR `authorId === currentUser.userId`.
  - `scope === 'sheet'`: returns tags linked exclusively to sheets where `userId === currentUser.userId`.
- **Rationale:** Prevents private sheet tags (e.g., personal campaign spoilers) from leaking into another user's autocomplete or global template suggestions, and avoids exposing private template tags to non-owners.

### 3. `Sheet.tags` Mutation via `POST /sheets` & `PATCH /sheets/:id` + Orphan Sweep

- **Decision:** Reuse `POST /sheets` (`tags?: string[]`) and `PATCH /sheets/:id` (`tags?: string[]`, already present in `updateSheetPayloadSchema`) rather than adding separate `/sheets/:id/tags` endpoints. When `tags` is updated on a `Sheet` alongside `data`, run the JSONB `data` merge and the Prisma `tags: { set: [], connectOrCreate }` update inside a single `prisma.$transaction`, then sweep orphaned `Tag` rows (`templates: { none: {} }, sheets: { none: {} }`).
- **Rationale:** Keeps the sheet mutation contract cohesive and atomic with autosave/metadata edits while strictly isolating `Sheet.tags` from `Template.tags`.

### 4. `tagMode=and|or` Query Parameter (Default `'or'`)

- **Decision:** Add optional `tagMode?: 'and' | 'or'` (defaulting to `'or'`) on `GET /templates` and `GET /sheets`.
  - `'or'`: `{ tags: { some: { name: { in: tagList } } } }`
  - `'and'`: one `{ tags: { some: { name: tag } } }` condition per normalized tag in `AND`.
- **Rationale:** Preserves backward compatibility with existing `GET /templates?tags=...` behavior while satisfying the `AND`/`OR` filtering requirement in `openspec/specs/tag-management/spec.md`.

## Risks / Trade-offs

- **Combined `data` JSONB merge + `tags` relation update in `SheetsService.update`:** Using `$queryRaw` for JSONB merge and Prisma `sheet.update` for `tags` requires executing both consistently. → Mitigation: Wrap both operations in `prisma.$transaction` when `dto.data !== undefined` and `dto.tags !== undefined`, and reload `tags` in the returned `SheetDetail`.
- **Duplicate tag logic across `TemplatesService` and `SheetsService`:** Both build `connectOrCreate` payloads and sweep orphans. → Mitigation: Extract a small shared helper (e.g. `apps/api/src/common/utils/tag-persistence.ts` or similar) for building `connectOrCreate` entries and sweeping orphaned `Tag` rows so `check:duplication` stays clean.
