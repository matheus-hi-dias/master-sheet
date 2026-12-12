## Why

Templates support basic tag assignment and `OR` filtering, while `Sheet` tags, scope-isolated tag autocomplete (`GET /tags`), `AND`/`OR` tag filtering, and client tag management UIs remain unimplemented. Implementing `tag-management` (Phase 2 of `docs/roadmap.md`) delivers dual-scope tag isolation across the API, shared contracts, Web, and Mobile.

## What Changes

- **Shared Tag Normalization & Contracts (`packages/contracts`)**: Add canonical `normalizeTagName`, `normalizeTags`, `tagScopeSchema`, `tagFilterModeSchema`, `listTagsQuerySchema`, and extend `createSheetPayloadSchema` and `listSheetsQuerySchema` with `tags` and `tagMode`.
- **Typed Tags API Client (`packages/api-client`)**: Add `endpoints/tags.ts` (`apiClient.tags.list`) and support `tagMode` (`and` | `or`) on `templates.list` and `tags`/`tagMode` on `sheets.list`.
- **Tags API Module & Sheet/Template Tagging (`apps/api`)**:
  - Implement `TagsModule`, `TagsController`, and `TagsService` exposing `GET /tags?scope=template|sheet&search=...` with strict scope isolation (public + owned templates for `template` scope; only current user's sheets for `sheet` scope).
  - Support `tags` on `POST /sheets`, `GET /sheets`, `GET /sheets/:id`, and `PATCH /sheets/:id` using `connectOrCreate`, `.toLowerCase().trim()` normalization, and orphan tag sweeping on updates and deletions without affecting `Template` tags.
  - Support `tagMode=and|or` (default `or`) on `GET /templates` and `GET /sheets`, and reuse shared `normalizeTags` in `TemplatesService`.
- **Mobile Tag UI (`apps/mobile`)**: Add a dedicated `SheetTagsModal` on `apps/mobile/app/sheets/[id].tsx` (per `docs/screens/tags.md`) with autocomplete from `apiClient.tags.list({ scope: 'sheet' })`, and add private tag filter chips on `apps/mobile/app/(tabs)/index.tsx`.
- **Web Tag Autocomplete & Filter Mode (`apps/web`)**: Add a reusable `TagAutocomplete` component (`apps/web/src/components/ui/TagAutocomplete.tsx`), integrate it into `BuilderHeader.tsx` (`scope="template"`), and add `AND`/`OR` filter mode + autocomplete suggestions in `TemplatesHub.tsx`.
- **Documentation**: Update `docs/api/contracts.md` with `TagsModule` (`GET /tags`) and `tags`/`tagMode` query/payload contracts.

## Capabilities

### New Capabilities

- None (extends existing `tag-management`, `sheet-management`, and `mobile-dynamic-sheets` capabilities).

### Modified Capabilities

- `tag-management`: Specify the `GET /tags` scope-isolated autocomplete endpoint, `tagMode=and|or` query parameter on template/sheet listings, shared normalization helpers in `@master-sheet/contracts`, and Web/Mobile tag UI behavior.
- `sheet-management`: Add optional `tags` persistence on `POST /sheets` and `PATCH /sheets/:id`, `tags` inclusion in `SheetSummary`/`SheetDetail`, orphan tag sweeping on update/delete, and `tags`/`tagMode` filtering on `GET /sheets`.
- `mobile-dynamic-sheets`: Add private sheet tag management modal (`SheetTagsModal`) and sheet list tag filtering in `apps/mobile`.

## Workspace Impact

- **`packages/contracts`**: Owns `normalizeTagName`, `normalizeTags`, `tagScopeSchema`, `tagFilterModeSchema`, `listTagsQuerySchema`, and `tags`/`tagMode` additions to sheet schemas.
- **`packages/api-client`**: Owns `endpoints/tags.ts` (`apiClient.tags.list`) and `tags`/`tagMode` query parameters on `templates.ts` and `sheets.ts`.
- **`apps/api`**: Owns `TagsModule` (`GET /tags`), sheet tag persistence/filtering in `SheetsModule`, `tagMode` in `TemplatesModule`, and orphan tag sweeping.
- **`apps/mobile`**: Owns `SheetTagsModal` and sheet tag filter UI in `app/(tabs)/index.tsx` and `app/sheets/[id].tsx`.
- **`apps/web`**: Owns `TagAutocomplete` component and integration in `BuilderHeader.tsx` and `TemplatesHub.tsx`.
- **Visual tokens / shared UI primitives**: None introduced (`@master-sheet/ui/tag` is reused as-is).

## Impact

- **API**: Adds `GET /tags` and extends `/sheets` and `/templates` queries/DTOs. No Prisma schema migration required (`Tag` M2M relations already exist).
- **Packages**: `@master-sheet/contracts` and `@master-sheet/api-client` export new tag helpers, schemas, and `apiClient.tags.list`.
- **Clients**: Web and Mobile gain scope-aware tag autocomplete and filtering.
- **Docs**: Updates `docs/api/contracts.md`.
