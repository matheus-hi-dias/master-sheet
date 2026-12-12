## Why

RPG sessions frequently run in venues with unstable or absent internet connectivity, yet Master-Sheet currently drops failed sheet mutations after an immediate rollback instead of persisting and synchronizing them when connectivity returns. Implementing a shared offline mutation queue, deterministic retry/coalescing engine, and clear sync/conflict UX across Web and Mobile protects player edits without sacrificing strict server validation and immediate rollback on `4xx`/conflict errors.

## What Changes

- Add a platform-neutral offline mutation queue engine in `@master-sheet/api-client` (`offline-queue.ts`) with injectable storage (`OfflineQueueStorage`) and connectivity (`ConnectivityMonitor`) contracts, `UpdateSheetPayload` coalescing, deterministic exponential backoff/retry scheduling, single-flight FIFO drain, and reconciliation/rejection event emitters.
- Wire Web (`apps/web`) offline persistence via `localStorage` and browser `online`/`offline` events, adding `WebSyncStatusBanner`, `WebOfflineSyncBridge`, `'Na fila (offline)'` save status + manual retry in `SheetEditorPage`, and queue clearing on logout/session loss.
- Install `@react-native-async-storage/async-storage@2.2.0` and `@react-native-community/netinfo@12.0.1` in `apps/mobile` (Expo SDK 58 compatible) with Jest mocks, wire `MobileSyncStatusBanner`, `MobileOfflineSyncBridge`, queued status + manual retry in `app/sheets/[id].tsx`, and queue clearing on logout/session loss.

## Capabilities

### New Capabilities

<!-- None -->

### Modified Capabilities

- `sheet-engine`: Extend Optimistic UI & Rollback to queue retryable offline/network/5xx sheet updates with payload coalescing and reconnect reconciliation while rolling back immediately on 4xx/conflict rejections.
- `web-sheet-editor`: Persist queued sheet mutations in `localStorage`, detect browser `online`/`offline` state, expose sync status banner and manual retry action, and clear queued mutations on logout/session loss.
- `mobile-dynamic-sheets`: Persist queued sheet mutations in `AsyncStorage`, detect real-time connectivity with `NetInfo`, expose sync status banner and manual retry action, and clear queued mutations on logout/session loss.

## Workspace Impact

- `packages/api-client`: Owns the platform-neutral offline mutation queue engine (`createOfflineMutationQueue`), `OfflineQueueStorage` and `ConnectivityMonitor` interfaces, `coalesceUpdateSheetPayloads`, `computeRetryDelayMs`, `isOfflineQueueRetryableError`, and reconciliation/rejection event contracts.
- `apps/web`: Owns `localStorage` storage adapter, browser `online`/`offline` monitor, `WebSyncStatusBanner`, `WebOfflineSyncBridge`, `useSheetEditor`/`useSheetUpdateMutation` queue integration, and `useAuthStore` logout clearing.
- `apps/mobile`: Owns `@react-native-async-storage/async-storage` and `@react-native-community/netinfo` adapters + `jest.setup.js` mocks, `MobileSyncStatusBanner`, `MobileOfflineSyncBridge`, `app/sheets/[id].tsx` queue integration, and `AuthContext` logout clearing.

## Impact

- Affected workspaces: `packages/api-client`, `apps/web`, `apps/mobile`, `openspec/specs/*`, `docs/roadmap.md`.
- New Mobile dependencies: `@react-native-async-storage/async-storage@2.2.0`, `@react-native-community/netinfo@12.0.1`.
- No API schema or backend endpoint changes required.
