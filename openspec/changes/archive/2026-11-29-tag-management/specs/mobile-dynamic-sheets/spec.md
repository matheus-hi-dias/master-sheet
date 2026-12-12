## ADDED Requirements

### Requirement: Mobile Private Sheet Tag Management and Filtering

The mobile application SHALL display private sheet tags and provide a dedicated `SheetTagsModal` on `apps/mobile/app/sheets/[id].tsx` for adding/removing tags via `apiClient.sheets.update`, as well as private tag filter chips on `apps/mobile/app/(tabs)/index.tsx` backed by `apiClient.tags.list({ scope: 'sheet' })` and `apiClient.sheets.list({ tags })`.

#### Scenario: Mobile sheets list filters by private tag chip

- **WHEN** a user selects a private tag chip on the Mobile Sheets tab
- **THEN** the list queries `apiClient.sheets.list({ tags: [selectedTag] })` and displays only matching sheets
