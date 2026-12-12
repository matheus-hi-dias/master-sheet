## ADDED Requirements

### Requirement: Web Offline Queue, Connectivity Detection, and Sync Status UX

The Web application SHALL back `@master-sheet/api-client`'s offline mutation queue with `localStorage` persistence and browser `online`/`offline` connectivity monitoring, clear queued mutations on logout or session loss, display a sync status banner (`WebSyncStatusBanner`) and sheet editor `'Na fila (offline)'` indicator with a `"Tentar novamente"` retry action, and immediately roll back optimistic state on `4xx` or conflict errors.

#### Scenario: Web queues edits offline in localStorage and syncs when back online

- **WHEN** an authenticated Web user edits a sheet in `/sheets/:id` while `navigator.onLine` is `false` and later fires a browser `online` event
- **THEN** the coalesced sheet update is persisted in `localStorage`, the editor displays `'Na fila (offline)'` and `WebSyncStatusBanner` without rolling back the optimistic edit, and returning online flushes the mutation and reconciles the server response

#### Scenario: Web clears offline queue on logout

- **WHEN** the Web user logs out or loses their session
- **THEN** `webOfflineQueue.clear()` removes all pending offline mutations from memory and `localStorage`
