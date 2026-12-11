## 1. Shared Contracts & API Client

- [x] 1.1 Add `normalizeTagName`, `normalizeTags`, `tagScopeSchema`, `TagScope`, `tagFilterModeSchema`, and `TagFilterMode` to `packages/contracts/src/sheet.ts`
- [x] 1.2 Add `listTagsQuerySchema` and extend `createSheetPayloadSchema` (`tags`) and `listSheetsQuerySchema` (`tags`, `tagMode`) in `packages/contracts/src/envelopes.ts`, plus unit tests in `packages/contracts/test/contracts.test.ts`
- [x] 1.3 Create `packages/api-client/src/endpoints/tags.ts` (`apiClient.tags.list`), register in `client.ts`/`index.ts`, extend `templates.ts` (`tagMode`) and `sheets.ts` (`tags`, `tagMode`), and add tests in `packages/api-client/test/endpoints.test.ts`

## 2. Backend TagsModule, Sheets & Templates Integration (`apps/api`)

- [x] 2.1 Create shared tag persistence helpers in `apps/api/src/common/utils/tag-persistence.ts` (connectOrCreate builder, tag filter builder for `and`/`or`, orphan tag sweep) using `normalizeTags` from `@master-sheet/contracts`
- [x] 2.2 Implement `TagsModule`, `TagsController` (`GET /tags` with `JwtAuthGuard`), `TagsService` (scope-isolated `template` vs `sheet` queries), `ListTagsQueryDto`, and `tags.service.spec.ts`, and register `TagsModule` in `apps/api/src/app.module.ts`
- [x] 2.3 Update `TemplatesService` & `TemplatesController` to use shared tag persistence helpers and support `tagMode=and|or` (default `or`), and add tests in `templates.service.spec.ts`
- [x] 2.4 Update `SheetsService`, `SheetOwnerGuard`, and sheet DTOs (`CreateSheetDto`, `UpdateSheetDto`, `ListSheetsQueryDto`) to support `tags` persistence/responses, orphan tag sweeping, and `tags`/`tagMode` filtering on `GET /sheets`, and add tests in `sheets.service.spec.ts`

## 3. Mobile & Web Tag UI

- [x] 3.1 Create `apps/mobile/components/sheet/SheetTagsModal.tsx` with `apiClient.tags.list({ scope: 'sheet' })` autocomplete and wire it into `apps/mobile/app/sheets/[id].tsx` via `apiClient.sheets.update`
- [x] 3.2 Add private tag filter chips to `apps/mobile/app/(tabs)/index.tsx` backed by `apiClient.tags.list({ scope: 'sheet' })` and `apiClient.sheets.list({ tags })`
- [x] 3.3 Create `apps/web/src/components/ui/TagAutocomplete.tsx` using `@master-sheet/ui/tag` and `apiClient.tags.list`, wire it into `apps/web/src/features/builder/components/BuilderHeader.tsx` (`scope="template"`), and add `tagMode` (`AND`/`OR`) toggle + autocomplete in `apps/web/src/features/templates/pages/TemplatesHub.tsx`

## 4. Documentation & Verification

- [x] 4.1 Update `docs/api/contracts.md` to document `Tags Module` (`GET /tags`) and `tags`/`tagMode` on `/templates` and `/sheets`
- [x] 4.2 Run `pnpm format`, `pnpm format:check`, `pnpm turbo run lint test build check-types`, `pnpm check:web-bundle`, `pnpm verify:design-system`, and `pnpm verify:invariants` and confirm all pass
