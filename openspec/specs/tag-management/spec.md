# tag-management Specification

## Requirements

### Requirement: Dual-Scope Tag Isolation

Tags operate in two isolated scopes. Template tags are global discovery metadata (system/generic) and are read-only for users who do not own the template. Sheet tags are private user organization tags. Mutating a Sheet's tags MUST NOT affect the source Template or any other user's sheets.

#### Scenario: Tagging a personal sheet

- **WHEN** an authenticated user adds or removes a tag on their own Sheet
- **THEN** only the Sheet tag relation changes and the underlying Template's tag set remains untouched.

#### Scenario: Consuming a public template's tags

- **WHEN** a user browses or forks a public template
- **THEN** the user cannot alter the template's global tags; the tags only serve gallery filtering.

### Requirement: Tag Normalization

All tag names MUST be normalized with `.toLowerCase().trim()` via the shared `normalizeTagName` and `normalizeTags` helpers in `@master-sheet/contracts` before persistence, filtering, or client submission to guarantee canonical, case-insensitive uniqueness.

#### Scenario: Normalizing mixed-case and padded tags

- **WHEN** a client or API receives `[" D&D ", "d&d", "Fantasy  ", ""]`
- **THEN** `normalizeTags` produces `["d&d", "fantasy"]` without duplicates or empty entries

### Requirement: Unique Tag Persistence (connectOrCreate)

Tag writes MUST use Prisma's `connectOrCreate` keyed on the unique normalized name so a tag is never duplicated. The correct N:N relation (Template or Sheet) is linked according to the dual-scope rule.

### Requirement: Guarded Tag Mutations

Endpoints that mutate tag relations MUST validate ownership (`OwnerGuard` / `SheetOwnerGuard` / `TemplateAccessGuard`) before changing template or sheet tags. Sheet endpoints may only change `Sheet` tags (`tags` on `POST /sheets` and `PATCH /sheets/:id`); template endpoints may only change `Template` tags. Orphaned `Tag` records with zero template and zero sheet links MUST be swept after tag updates or deletions.

#### Scenario: Updating sheet tags leaves template tags and other users untouched

- **WHEN** an authenticated sheet owner sends `PATCH /sheets/:id` with `{ "tags": ["campaign-1", "boss"] }`
- **THEN** only that sheet's tag links are updated via `connectOrCreate`, orphaned tags are swept, and the source template's tags remain unchanged

### Requirement: Complex Filtering

Gallery discovery MUST support `AND`/`OR` tag filters via query parameters (`?tags=d&d,fantasy&tagMode=and|or`, defaulting to `or`) for template filtering. A user's sheet listing (`GET /sheets`) MUST allow filtering their private sheets by `?tags=...&tagMode=and|or`.

#### Scenario: Filtering with tagMode=and requires every specified tag

- **WHEN** a client requests `GET /templates?tags=dnd,homebrew&tagMode=and` or `GET /sheets?tags=campaign,active&tagMode=and`
- **THEN** only records associated with both tags are returned

### Requirement: Scope-Isolated Tag Discovery (`GET /tags`)

Authenticated users SHALL be able to query tag suggestions via `GET /tags?scope=template|sheet&search=...`. When `scope=template`, the API MUST return only tags linked to public templates or templates authored by `currentUser.userId`. When `scope=sheet`, the API MUST return only tags linked to sheets owned by `currentUser.userId`.

#### Scenario: Sheet tag autocomplete excludes other users' and template-only tags

- **WHEN** an authenticated user requests `GET /tags?scope=sheet&search=cam`
- **THEN** the API returns only tags matching `"cam"` that belong to sheets owned by `currentUser.userId`

#### Scenario: Template tag autocomplete returns accessible template tags

- **WHEN** an authenticated user requests `GET /tags?scope=template`
- **THEN** the API returns tags linked to public templates or the user's own templates, excluding tags used exclusively on other users' private templates or sheets

### Requirement: Web & Mobile Tag Autocomplete and Management UI

Web SHALL provide a reusable `TagAutocomplete` component (`apps/web/src/components/ui/TagAutocomplete.tsx`) backed by `apiClient.tags.list`, integrated into `BuilderHeader.tsx` (`scope="template"`) and `TemplatesHub.tsx` / `Dashboard.tsx` (with `AND`/`OR` filter mode toggle). `TagAutocomplete` SHALL render its suggestion popover at `z-30`, preserve open state via DOM `relatedTarget` containment (without leaky blur timeouts) and `mouseDown` `preventDefault()` so scrollbar or chip clicks succeed, close on `Escape` or focus leaving the component, prevent unintended form submission on `Enter`, and `useTagFilterState.clearTags()` SHALL invoke its `onChange` callback. Mobile SHALL provide a dedicated `SheetTagsModal` for managing private sheet tags on `apps/mobile/app/sheets/[id].tsx` and tag filter chips on `apps/mobile/app/(tabs)/index.tsx`.

#### Scenario: Web tag autocomplete handles focus, scrollbar mouseDown, and Escape cleanly

- **WHEN** a user opens `TagAutocomplete` suggestions, presses `mouseDown` inside the popover, blurs to an internal element vs external element, or presses `Escape`
- **THEN** `mouseDown` and internal `relatedTarget` blur do not collapse the dropdown, external blur or `Escape` closes it immediately without dangling timers, and `clearTags()` notifies pagination listeners via `onChange`

#### Scenario: Mobile user manages sheet tags in dedicated modal

- **WHEN** a user opens `SheetTagsModal` on a character sheet in `apps/mobile` and adds or removes a tag
- **THEN** the modal queries `apiClient.tags.list({ scope: 'sheet' })` for suggestions and saves normalized tags via `apiClient.sheets.update`
