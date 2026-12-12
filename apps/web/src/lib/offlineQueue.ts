import { useSyncExternalStore } from 'react';
import {
  createOfflineMutationQueue,
  type ConnectivityMonitor,
  type OfflineQueueSnapshot,
  type OfflineQueueStorage,
} from '@master-sheet/api-client';
import { apiClient } from './apiClient';

const webLocalStorageAdapter: OfflineQueueStorage = {
  getItem(key) {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota / private-browsing write failures.
    }
  },
  removeItem(key) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access failures.
    }
  },
};

const webConnectivityMonitor: ConnectivityMonitor = {
  isOnline() {
    if (typeof navigator === 'undefined') return true;
    return navigator.onLine !== false;
  },
  subscribe(listener) {
    if (typeof window === 'undefined') {
      return () => undefined;
    }
    const handleOnline = () => listener(true);
    const handleOffline = () => listener(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  },
};

export const webOfflineQueue = createOfflineMutationQueue({
  executor: (mutation) =>
    apiClient.sheets.update(mutation.resourceId, mutation.payload),
  storage: webLocalStorageAdapter,
  connectivity: webConnectivityMonitor,
});

export function useWebOfflineSnapshot(): OfflineQueueSnapshot {
  return useSyncExternalStore(
    webOfflineQueue.subscribe,
    webOfflineQueue.getSnapshot,
    webOfflineQueue.getSnapshot,
  );
}
