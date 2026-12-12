## ADDED Requirements

### Requirement: Mobile Offline Queue, Connectivity Detection, and Sync Status UX

The Mobile application SHALL back `@master-sheet/api-client`'s offline mutation queue with `@react-native-async-storage/async-storage` persistence and real-time `@react-native-community/netinfo` connectivity monitoring, clear queued mutations on logout or session loss, display `MobileSyncStatusBanner` and a queued status indicator with a `"Tentar novamente"` retry action, and immediately roll back optimistic state on `4xx` or conflict errors.

#### Scenario: Mobile queues edits offline in AsyncStorage and syncs on NetInfo reconnect

- **WHEN** an authenticated Mobile user edits a sheet in `apps/mobile/app/sheets/[id].tsx` while `NetInfo` reports offline and later transitions back online
- **THEN** the coalesced sheet update is persisted in `AsyncStorage`, the optimistic UI remains intact with `MobileSyncStatusBanner` visible, and reconnecting flushes the mutation and reconciles the cached sheet

#### Scenario: Mobile clears offline queue on logout

- **WHEN** the Mobile user logs out or their session ends
- **THEN** `mobileOfflineQueue.clear()` clears all pending offline mutations from memory and `AsyncStorage`
