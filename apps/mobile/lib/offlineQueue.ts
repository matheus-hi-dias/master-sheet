import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import {
  createOfflineMutationQueue,
  type ConnectivityMonitor,
  type OfflineQueueSnapshot,
  type OfflineQueueStorage,
} from '@master-sheet/api-client';
import { apiClient } from './apiClient';

function isNetInfoOnline(state: NetInfoState): boolean {
  return Boolean(state.isConnected) && state.isInternetReachable !== false;
}

const mobileAsyncStorageAdapter: OfflineQueueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

const mobileNetInfoMonitor: ConnectivityMonitor = {
  async isOnline() {
    try {
      const state = await NetInfo.fetch();
      return isNetInfoOnline(state);
    } catch {
      return true;
    }
  },
  subscribe(listener) {
    return NetInfo.addEventListener((state) => {
      listener(isNetInfoOnline(state));
    });
  },
};

export const mobileOfflineQueue = createOfflineMutationQueue({
  executor: (mutation) =>
    apiClient.sheets.update(mutation.resourceId, mutation.payload),
  storage: mobileAsyncStorageAdapter,
  connectivity: mobileNetInfoMonitor,
});

export function useMobileOfflineSnapshot(): OfflineQueueSnapshot {
  return useSyncExternalStore(
    mobileOfflineQueue.subscribe,
    mobileOfflineQueue.getSnapshot,
    mobileOfflineQueue.getSnapshot,
  );
}
