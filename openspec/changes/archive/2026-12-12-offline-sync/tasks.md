# Tasks: `offline-sync`

## 1. Shared Offline Queue Engine (`packages/api-client`)

- [x] 1.1 Write unit tests in `packages/api-client/test/offline-queue.test.ts` covering coalescing, storage hydration, deterministic backoff, retryable vs 4xx immediate rollback, reconnect FIFO drain, `clear()`, and `dispose()`
- [x] 1.2 Implement `packages/api-client/src/offline-queue.ts` and export its contracts from `packages/api-client/src/index.ts`, then verify `pnpm --filter @master-sheet/api-client test` and `build`

## 2. Web Offline Persistence & Sync UX (`apps/web`)

- [x] 2.1 Implement `apps/web/src/lib/offlineQueue.ts` (`localStorage` + browser `online`/`offline` events), `WebSyncStatusBanner`, `WebOfflineSyncBridge`, and `useAuthStore` logout/session-loss queue clearing
- [x] 2.2 Integrate `webOfflineQueue` into `useSheetUpdateMutation`, `useSheetEditor`, and `SheetEditorPage` (`'Na fila (offline)'` status + `"Tentar novamente"` button) and add Web Jest tests

## 3. Mobile Offline Persistence & Sync UX (`apps/mobile`)

- [x] 3.1 Install Expo SDK 58 compatible `@react-native-async-storage/async-storage@2.2.0` and `@react-native-community/netinfo@12.0.1` via `pnpm` and configure `apps/mobile/jest.setup.js` mocks
- [x] 3.2 Implement `apps/mobile/lib/offlineQueue.ts` (`AsyncStorage` + `NetInfo`), `MobileSyncStatusBanner`, `MobileOfflineSyncBridge`, `AuthContext` logout/session-loss clearing, and `app/sheets/[id].tsx` queue/retry/rollback integration with Jest tests

## 4. Verification

- [x] 4.1 Run impacted `check-types`, `test`, `pnpm verify:invariants`, `pnpm format:check`, `pnpm check:token-drift`, and `openspec validate "offline-sync" --type change --strict`
