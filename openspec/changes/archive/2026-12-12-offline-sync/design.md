# Design: Offline-First Resilience & Sync (`offline-sync`)

## Architecture Overview

```
Web (localStorage + navigator.onLine / window online|offline) ──┐
                                                                  ├──▶ @master-sheet/api-client (createOfflineMutationQueue)
Mobile (AsyncStorage + @react-native-community/netinfo) ──────────┘         │
                                                                            ├── Coalesce per resourceId (`UpdateSheetPayload`)
                                                                            ├── Persist JSON queue via `OfflineQueueStorage`
                                                                            ├── Single-flight FIFO drain + deterministic backoff
                                                                            └── Emit `reconciled` / `rejected` / `snapshot` events
```

## Shared Queue Engine (`packages/api-client/src/offline-queue.ts`)

1. **Injectable Contracts**:
   - `OfflineQueueStorage`: `getItem`, `setItem`, `removeItem` (sync or async return). Includes `createMemoryQueueStorage()`.
   - `ConnectivityMonitor`: `isOnline()`, `subscribe(listener)`. Includes `createStaticConnectivityMonitor(initialOnline)`.
2. **Coalescing Semantics**:
   - `coalesceUpdateSheetPayloads(base, incoming)` merges `data` shallowly (`{ ...base.data, ...incoming.data }`) matching PostgreSQL JSONB merge semantics, while replacing `character` or `tags` when `incoming` defines them.
   - Only non-in-flight queued items for the same `resourceId` coalesce; an in-flight mutation stays isolated while newer edits coalesce behind it.
3. **Retry vs Immediate Rollback**:
   - `isOfflineQueueRetryableError(error)` returns `true` **only** when `isApiError(error) && !error.aborted && (error.status === 0 || error.status === 408 || error.status >= 500)`.
   - All `4xx` errors (`400`, `401`, `403`, `404`, `409`, `422`, `429`), aborted calls, and non-`ApiError` rejections return `false`:
     - During live `enqueueSheetUpdate`, non-retryable errors are never persisted and immediately rethrow so the caller rolls back React Query cache + form state.
     - During background `flush()`, non-retryable errors dequeue the item immediately, record `lastError`, and emit `onRejected` so the app invalidates/rolls back the affected sheet.
4. **Deterministic Exponential Backoff**:
   - `computeRetryDelayMs(attempt, options)`: `Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, Math.max(0, attempt - 1)))` with defaults `baseDelayMs = 1_000`, `factor = 2`, `maxDelayMs = 30_000`, `maxAttempts = 5`.
   - When `attempts >= maxAttempts`, `nextRetryAt` is set to `null` (item stays in queue counted under `failedCount`, awaiting manual `retryNow()` or an `offline -> online` transition).
5. **Lifecycle & Safety**:
   - `getSnapshot()` returns a referentially stable snapshot object compatible with `React.useSyncExternalStore`.
   - `hydrate()` safely ignores malformed JSON in storage, checks initial connectivity, subscribes once, and flushes due items when online.
   - `clear()` cancels timers, empties in-memory items and `lastError`, deletes `storageKey`, and notifies listeners (invoked on logout and session loss).
   - `dispose()` clears timers and unsubscribes connectivity listeners so tests exit cleanly without open handles.

## Web Integration (`apps/web`)

- `apps/web/src/lib/offlineQueue.ts`: `localStorage` adapter (try/catch safe) + `window` `online`/`offline` monitor + `useWebOfflineSnapshot()`.
- `apps/web/src/store/useAuthStore.ts`: calls `webOfflineQueue.clear()` on `logout()` and session loss; calls `webOfflineQueue.hydrate()` on authenticated session.
- `apps/web/src/components/layout/WebSyncStatusBanner.tsx`: renders `WebOfflineSyncBridge` (mounted in `App.tsx` inside `QueryClientProvider` to reconcile React Query cache on `onReconciled` and toast + invalidate on `onRejected`) and `WebSyncStatusBanner` (mounted in `DashboardLayout.tsx`) displaying offline/syncing/pending/error states and a `"Tentar novamente"` button.
- `apps/web/src/features/sheets/hooks/useSheetUpdateMutation.ts`, `useSheetEditor.ts`, `SheetEditorPage.tsx`: adds `'queued'` save status (`'Na fila (offline)'`), preserves optimistic cache when queued, routes unmount flush through `webOfflineQueue.enqueueSheetUpdate`, reconciles/rolls back on background events, and renders a `"Tentar novamente"` button beside the status badge when queued/errored with pending items.

## Mobile Integration (`apps/mobile`)

- Dependencies: `@react-native-async-storage/async-storage@2.2.0` and `@react-native-community/netinfo@12.0.1` (Expo SDK 58 bundled versions), mocked in `apps/mobile/jest.setup.js`.
- `apps/mobile/lib/offlineQueue.ts`: `AsyncStorage` adapter + `NetInfo` monitor + `useMobileOfflineSnapshot()`.
- `apps/mobile/context/AuthContext.tsx`: clears `mobileOfflineQueue` on `logout()` and session loss; hydrates on active session.
- `apps/mobile/components/MobileSyncStatusBanner.tsx`: renders `MobileOfflineSyncBridge` (mounted in `app/_layout.tsx`) and `MobileSyncStatusBanner` (mounted in `app/(tabs)/index.tsx` and `app/sheets/[id].tsx`) with `"Tentar novamente"` button.
- `apps/mobile/app/sheets/[id].tsx`: supports `'queued'` save status, routes `updateSheetMutation`, `updateTagsMutation`, and unmount flush through `mobileOfflineQueue.enqueueSheetUpdate`, preserves optimistic edits when queued, and rolls back immediately on `4xx`/conflict.
