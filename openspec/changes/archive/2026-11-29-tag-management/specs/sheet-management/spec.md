## ADDED Requirements

### Requirement: Sheet Tag Persistence and Filtering

`POST /sheets` and `PATCH /sheets/:id` SHALL accept an optional `tags: string[]` (up to 20 tags, each max 32 chars), normalize them with `normalizeTags`, and persist them via Prisma `connectOrCreate` without affecting `Template` tags. `SheetSummary` and `SheetDetail` responses MUST include `tags`. `GET /sheets` MUST support optional `tags` (comma-separated) and `tagMode` (`and` | `or`, defaulting to `or`) query filters, and `PATCH`/`DELETE` MUST sweep orphaned `Tag` records.

#### Scenario: Creating and filtering sheets by private tags

- **WHEN** an authenticated user creates a sheet with `tags: ["Curse of Strahd", "Lv5"]` and requests `GET /sheets?tags=lv5`
- **THEN** the created sheet stores normalized `["curse of strahd", "lv5"]` and appears in the filtered `GET /sheets` result
