import type { SheetDetail, UpdateSheetPayload } from '@master-sheet/contracts';
import { isApiError } from './errors';

export const DEFAULT_OFFLINE_QUEUE_STORAGE_KEY =
  'master-sheet:offline-queue:v1';

export const DEFAULT_OFFLINE_BACKOFF: Required<BackoffOptions> = {
  baseDelayMs: 1_000,
  factor: 2,
  maxDelayMs: 30_000,
  maxAttempts: 5,
};

export interface OfflineQueueStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

export type ConnectivityListener = (online: boolean) => void;

export interface ConnectivityMonitor {
  isOnline(): boolean | Promise<boolean>;
  subscribe(listener: ConnectivityListener): () => void;
}

export interface BackoffOptions {
  baseDelayMs?: number;
  factor?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
}

export interface QueuedMutation {
  readonly id: string;
  readonly kind: 'sheet:update';
  readonly resourceId: string;
  readonly payload: UpdateSheetPayload;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly attempts: number;
  readonly nextRetryAt: number | null;
  readonly lastError: string | null;
}

export interface OfflineQueueSnapshot {
  readonly isOnline: boolean;
  readonly isSyncing: boolean;
  readonly pendingCount: number;
  readonly failedCount: number;
  readonly items: readonly QueuedMutation[];
  readonly lastError: string | null;
  readonly lastSyncedAt: number | null;
}

export type EnqueueSheetUpdateResult =
  | { readonly status: 'synced'; readonly sheet: SheetDetail }
  | { readonly status: 'queued'; readonly mutation: QueuedMutation };

export interface OfflineQueueReconciledEvent {
  readonly mutation: QueuedMutation;
  readonly result: SheetDetail;
}

export interface OfflineQueueRejectedEvent {
  readonly mutation: QueuedMutation;
  readonly error: unknown;
}

export interface OfflineMutationQueueOptions {
  executor: (mutation: QueuedMutation) => Promise<SheetDetail>;
  storage: OfflineQueueStorage;
  connectivity: ConnectivityMonitor;
  storageKey?: string;
  backoff?: BackoffOptions;
  now?: () => number;
  onReconciled?: (event: OfflineQueueReconciledEvent) => void;
  onRejected?: (event: OfflineQueueRejectedEvent) => void;
}

export interface OfflineMutationQueue {
  hydrate(): Promise<void>;
  enqueueSheetUpdate(
    sheetId: string,
    payload: UpdateSheetPayload,
  ): Promise<EnqueueSheetUpdateResult>;
  flush(): Promise<void>;
  retryNow(): Promise<void>;
  clear(): Promise<void>;
  getSnapshot(): OfflineQueueSnapshot;
  subscribe(listener: () => void): () => void;
  onReconciled(
    listener: (event: OfflineQueueReconciledEvent) => void,
  ): () => void;
  onRejected(listener: (event: OfflineQueueRejectedEvent) => void): () => void;
  dispose(): void;
}

export function createMemoryQueueStorage(): OfflineQueueStorage {
  const store = new Map<string, string>();
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

export function createStaticConnectivityMonitor(
  initialOnline = true,
): ConnectivityMonitor & { setOnline(online: boolean): void } {
  let online = initialOnline;
  const listeners = new Set<ConnectivityListener>();

  return {
    isOnline() {
      return online;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setOnline(nextOnline) {
      if (online === nextOnline) return;
      online = nextOnline;
      for (const listener of listeners) {
        listener(online);
      }
    },
  };
}

export function computeRetryDelayMs(
  attempt: number,
  options?: BackoffOptions,
): number {
  const baseDelayMs =
    options?.baseDelayMs ?? DEFAULT_OFFLINE_BACKOFF.baseDelayMs;
  const factor = options?.factor ?? DEFAULT_OFFLINE_BACKOFF.factor;
  const maxDelayMs = options?.maxDelayMs ?? DEFAULT_OFFLINE_BACKOFF.maxDelayMs;
  const exponent = Math.max(0, attempt - 1);
  return Math.min(
    maxDelayMs,
    Math.round(baseDelayMs * Math.pow(factor, exponent)),
  );
}

/**
 * Only transient transport failures (`status === 0`), timeouts (`408`), and
 * `5xx` server responses are retried in the offline queue. Client `4xx`
 * rejections (including `400`, `401`, `403`, `404`, `409`, `422`, `429`),
 * caller aborts, and unexpected non-API errors roll back immediately.
 */
export function isOfflineQueueRetryableError(error: unknown): boolean {
  if (!isApiError(error)) {
    return false;
  }
  if (error.aborted) {
    return false;
  }
  return error.status === 0 || error.status === 408 || error.status >= 500;
}

export function coalesceUpdateSheetPayloads(
  base: UpdateSheetPayload,
  incoming: UpdateSheetPayload,
): UpdateSheetPayload {
  const merged: UpdateSheetPayload = {};

  const character =
    incoming.character !== undefined ? incoming.character : base.character;
  if (character !== undefined) {
    merged.character = character;
  }

  const tags = incoming.tags !== undefined ? incoming.tags : base.tags;
  if (tags !== undefined) {
    merged.tags = tags;
  }

  if (base.data !== undefined || incoming.data !== undefined) {
    merged.data = {
      ...(base.data ?? {}),
      ...(incoming.data ?? {}),
    };
  }

  return merged;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePersistedQueue(raw: string | null): QueuedMutation[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: QueuedMutation[] = [];
    for (const entry of parsed) {
      if (!isPlainRecord(entry)) continue;
      if (
        typeof entry.id !== 'string' ||
        entry.kind !== 'sheet:update' ||
        typeof entry.resourceId !== 'string' ||
        !isPlainRecord(entry.payload)
      ) {
        continue;
      }
      valid.push({
        id: entry.id,
        kind: 'sheet:update',
        resourceId: entry.resourceId,
        payload: entry.payload as UpdateSheetPayload,
        createdAt:
          typeof entry.createdAt === 'number' ? entry.createdAt : Date.now(),
        updatedAt:
          typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now(),
        attempts:
          typeof entry.attempts === 'number' && entry.attempts >= 0
            ? entry.attempts
            : 0,
        nextRetryAt:
          typeof entry.nextRetryAt === 'number' ? entry.nextRetryAt : null,
        lastError: typeof entry.lastError === 'string' ? entry.lastError : null,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

function errorMessageOf(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Sync failed';
}

export function createOfflineMutationQueue(
  options: OfflineMutationQueueOptions,
): OfflineMutationQueue {
  const storageKey = options.storageKey ?? DEFAULT_OFFLINE_QUEUE_STORAGE_KEY;
  const maxAttempts =
    options.backoff?.maxAttempts ?? DEFAULT_OFFLINE_BACKOFF.maxAttempts;
  const now = options.now ?? (() => Date.now());

  let items: QueuedMutation[] = [];
  let isOnline = true;
  let isFlushing = false;
  let inFlightDirectCount = 0;
  let inFlightFlushId: string | null = null;
  const inFlightDirectResources = new Set<string>();
  let lastError: string | null = null;
  let lastSyncedAt: number | null = null;

  let hydrated = false;
  let hydratePromise: Promise<void> | null = null;
  let flushPromise: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribeConnectivity: (() => void) | null = null;
  let disposed = false;
  let epoch = 0;
  let sequence = 0;

  const snapshotListeners = new Set<() => void>();
  const reconciledListeners = new Set<
    (event: OfflineQueueReconciledEvent) => void
  >();
  const rejectedListeners = new Set<
    (event: OfflineQueueRejectedEvent) => void
  >();

  if (options.onReconciled) {
    reconciledListeners.add(options.onReconciled);
  }
  if (options.onRejected) {
    rejectedListeners.add(options.onRejected);
  }

  const buildSnapshot = (): OfflineQueueSnapshot => {
    const failedCount = items.filter(
      (item) => item.attempts >= maxAttempts && item.lastError !== null,
    ).length;
    return {
      isOnline,
      isSyncing: isFlushing || inFlightDirectCount > 0,
      pendingCount: items.length,
      failedCount,
      items: items.slice(),
      lastError,
      lastSyncedAt,
    };
  };

  let snapshot: OfflineQueueSnapshot = buildSnapshot();

  const emitSnapshot = () => {
    snapshot = buildSnapshot();
    for (const listener of snapshotListeners) {
      listener();
    }
  };

  const emitReconciled = (event: OfflineQueueReconciledEvent) => {
    for (const listener of reconciledListeners) {
      listener(event);
    }
  };

  const emitRejected = (event: OfflineQueueRejectedEvent) => {
    for (const listener of rejectedListeners) {
      listener(event);
    }
  };

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const persistQueue = async (expectedEpoch: number) => {
    if (disposed || expectedEpoch !== epoch) return;
    if (items.length === 0) {
      await options.storage.removeItem(storageKey);
      return;
    }
    await options.storage.setItem(storageKey, JSON.stringify(items));
  };

  const scheduleNextRetry = () => {
    clearRetryTimer();
    if (disposed || !isOnline || isFlushing) return;

    const nowMs = now();
    let earliestRetryAt: number | null = null;

    for (const item of items) {
      if (item.attempts >= maxAttempts) continue;
      if (item.nextRetryAt === null) {
        earliestRetryAt = nowMs;
        break;
      }
      if (earliestRetryAt === null || item.nextRetryAt < earliestRetryAt) {
        earliestRetryAt = item.nextRetryAt;
      }
    }

    if (earliestRetryAt === null) return;
    const delayMs = Math.max(0, earliestRetryAt - nowMs);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!disposed) {
        void flush();
      }
    }, delayMs);
  };

  const nextMutationId = (timestamp: number): string => {
    sequence += 1;
    return `mut-${timestamp}-${sequence}`;
  };

  const handleConnectivityChange = (nextOnline: boolean) => {
    if (disposed) return;
    const becameOnline = !isOnline && nextOnline;
    isOnline = nextOnline;

    if (!nextOnline) {
      clearRetryTimer();
      emitSnapshot();
      return;
    }

    if (becameOnline && items.length > 0) {
      items = items.map((item) => ({
        ...item,
        nextRetryAt: null,
      }));
    }
    emitSnapshot();
    if (items.length > 0) {
      void flush();
    }
  };

  const hydrate = async (): Promise<void> => {
    if (disposed) return;
    if (hydrated) {
      isOnline = Boolean(await options.connectivity.isOnline());
      emitSnapshot();
      return;
    }
    if (hydratePromise) {
      return hydratePromise;
    }

    const startEpoch = epoch;
    hydratePromise = (async () => {
      const [rawQueue, online] = await Promise.all([
        options.storage.getItem(storageKey),
        options.connectivity.isOnline(),
      ]);

      if (disposed || startEpoch !== epoch) return;

      const persisted = parsePersistedQueue(rawQueue);
      if (items.length === 0) {
        items = persisted;
      } else if (persisted.length > 0) {
        const existingIds = new Set(items.map((item) => item.id));
        items = [
          ...persisted.filter((item) => !existingIds.has(item.id)),
          ...items,
        ];
      }

      isOnline = Boolean(online);
      hydrated = true;

      if (!unsubscribeConnectivity) {
        unsubscribeConnectivity = options.connectivity.subscribe(
          handleConnectivityChange,
        );
      }

      emitSnapshot();

      if (isOnline && items.length > 0) {
        void flush();
      } else if (!isOnline) {
        clearRetryTimer();
      }
    })().finally(() => {
      hydratePromise = null;
    });

    return hydratePromise;
  };

  const upsertQueuedMutation = async (
    sheetId: string,
    payload: UpdateSheetPayload,
    mutationError: string | null,
    initialAttempts: number,
    nextRetryAt: number | null,
    expectedEpoch: number,
  ): Promise<QueuedMutation> => {
    const timestamp = now();
    const existingIndex = items.findIndex(
      (item) =>
        item.kind === 'sheet:update' &&
        item.resourceId === sheetId &&
        item.id !== inFlightFlushId,
    );

    let mutation: QueuedMutation;
    if (existingIndex >= 0) {
      const existing = items[existingIndex];
      mutation = {
        ...existing,
        payload: coalesceUpdateSheetPayloads(existing.payload, payload),
        updatedAt: timestamp,
        attempts: initialAttempts,
        nextRetryAt,
        lastError: mutationError,
      };
      items = items.map((entry, idx) =>
        idx === existingIndex ? mutation : entry,
      );
    } else {
      mutation = {
        id: nextMutationId(timestamp),
        kind: 'sheet:update',
        resourceId: sheetId,
        payload,
        createdAt: timestamp,
        updatedAt: timestamp,
        attempts: initialAttempts,
        nextRetryAt,
        lastError: mutationError,
      };
      items = [...items, mutation];
    }

    if (mutationError) {
      lastError = mutationError;
    }

    await persistQueue(expectedEpoch);
    if (!disposed && expectedEpoch === epoch) {
      emitSnapshot();
      scheduleNextRetry();
    }
    return mutation;
  };

  const flush = async (): Promise<void> => {
    if (disposed) return;
    if (!hydrated) {
      await hydrate();
    }
    if (flushPromise) {
      return flushPromise;
    }

    const startEpoch = epoch;
    flushPromise = (async () => {
      clearRetryTimer();
      isFlushing = true;
      emitSnapshot();

      try {
        while (!disposed && startEpoch === epoch) {
          const online = Boolean(await options.connectivity.isOnline());
          if (disposed || startEpoch !== epoch) break;
          if (!online) {
            isOnline = false;
            break;
          }
          isOnline = true;

          const nowMs = now();
          const candidateIndex = items.findIndex(
            (item) =>
              item.attempts < maxAttempts &&
              (item.nextRetryAt === null || item.nextRetryAt <= nowMs),
          );

          if (candidateIndex < 0) {
            break;
          }

          const target = items[candidateIndex];
          inFlightFlushId = target.id;
          try {
            const result = await options.executor(target);
            if (disposed || startEpoch !== epoch) break;

            items = items.filter((entry) => entry.id !== target.id);
            lastSyncedAt = now();
            if (items.length === 0) {
              lastError = null;
            }
            await persistQueue(startEpoch);
            emitSnapshot();
            emitReconciled({ mutation: target, result });
          } catch (error) {
            if (disposed || startEpoch !== epoch) break;

            const message = errorMessageOf(error);
            if (!isOfflineQueueRetryableError(error)) {
              items = items.filter((entry) => entry.id !== target.id);
              lastError = message;
              await persistQueue(startEpoch);
              emitSnapshot();
              emitRejected({ mutation: target, error });
              continue;
            }

            const nextAttempts = target.attempts + 1;
            const nextRetryAt =
              nextAttempts < maxAttempts
                ? now() + computeRetryDelayMs(nextAttempts, options.backoff)
                : null;

            items = items.map((entry) =>
              entry.id === target.id
                ? {
                    ...entry,
                    attempts: nextAttempts,
                    nextRetryAt,
                    lastError: message,
                  }
                : entry,
            );
            lastError = message;
            await persistQueue(startEpoch);
            emitSnapshot();

            // Stop draining further mutations on transport/offline failure.
            if (isApiError(error) && error.status === 0) {
              break;
            }
          } finally {
            if (inFlightFlushId === target.id) {
              inFlightFlushId = null;
            }
          }
        }
      } finally {
        isFlushing = false;
        inFlightFlushId = null;
        if (!disposed && startEpoch === epoch) {
          emitSnapshot();
          scheduleNextRetry();
        }
      }
    })().finally(() => {
      flushPromise = null;
    });

    return flushPromise;
  };

  const enqueueSheetUpdate = async (
    sheetId: string,
    payload: UpdateSheetPayload,
  ): Promise<EnqueueSheetUpdateResult> => {
    if (!hydrated) {
      await hydrate();
    }

    const startEpoch = epoch;
    const online = Boolean(await options.connectivity.isOnline());
    if (online !== isOnline) {
      isOnline = online;
    }

    const hasExistingForResource =
      inFlightDirectResources.has(sheetId) ||
      items.some(
        (item) => item.kind === 'sheet:update' && item.resourceId === sheetId,
      );

    if (!isOnline || hasExistingForResource) {
      const mutation = await upsertQueuedMutation(
        sheetId,
        payload,
        null,
        0,
        null,
        startEpoch,
      );
      if (isOnline && !isFlushing && !inFlightDirectResources.has(sheetId)) {
        void flush();
      }
      return { status: 'queued', mutation };
    }

    const timestamp = now();
    const candidate: QueuedMutation = {
      id: nextMutationId(timestamp),
      kind: 'sheet:update',
      resourceId: sheetId,
      payload,
      createdAt: timestamp,
      updatedAt: timestamp,
      attempts: 0,
      nextRetryAt: null,
      lastError: null,
    };

    inFlightDirectCount += 1;
    inFlightDirectResources.add(sheetId);
    emitSnapshot();

    try {
      const sheet = await options.executor(candidate);
      if (!disposed && startEpoch === epoch) {
        lastSyncedAt = now();
        if (items.length === 0) {
          lastError = null;
        }
        emitSnapshot();
        emitReconciled({ mutation: candidate, result: sheet });
      }
      return { status: 'synced', sheet };
    } catch (error) {
      if (disposed || startEpoch !== epoch) {
        throw error;
      }

      if (!isOfflineQueueRetryableError(error)) {
        lastError = errorMessageOf(error);
        emitSnapshot();
        throw error;
      }

      const message = errorMessageOf(error);
      const nextRetryAt =
        1 < maxAttempts
          ? now() + computeRetryDelayMs(1, options.backoff)
          : null;
      const mutation = await upsertQueuedMutation(
        sheetId,
        payload,
        message,
        1,
        nextRetryAt,
        startEpoch,
      );
      return { status: 'queued', mutation };
    } finally {
      inFlightDirectCount = Math.max(0, inFlightDirectCount - 1);
      inFlightDirectResources.delete(sheetId);
      if (!disposed && startEpoch === epoch) {
        emitSnapshot();
        if (
          isOnline &&
          items.some(
            (item) =>
              item.attempts < maxAttempts &&
              (item.nextRetryAt === null || item.nextRetryAt <= now()),
          )
        ) {
          void flush();
        }
      }
    }
  };

  const retryNow = async (): Promise<void> => {
    if (disposed) return;
    if (!hydrated) {
      await hydrate();
    }
    clearRetryTimer();
    const startEpoch = epoch;
    items = items.map((item) => ({
      ...item,
      attempts: 0,
      nextRetryAt: null,
      lastError: null,
    }));
    lastError = null;
    isOnline = Boolean(await options.connectivity.isOnline());
    await persistQueue(startEpoch);
    if (!disposed && startEpoch === epoch) {
      emitSnapshot();
      await flush();
    }
  };

  const clear = async (): Promise<void> => {
    epoch += 1;
    clearRetryTimer();
    items = [];
    lastError = null;
    isFlushing = false;
    inFlightFlushId = null;
    inFlightDirectCount = 0;
    inFlightDirectResources.clear();
    await options.storage.removeItem(storageKey);
    if (!disposed) {
      emitSnapshot();
    }
  };

  const dispose = (): void => {
    disposed = true;
    clearRetryTimer();
    if (unsubscribeConnectivity) {
      unsubscribeConnectivity();
      unsubscribeConnectivity = null;
    }
    snapshotListeners.clear();
    reconciledListeners.clear();
    rejectedListeners.clear();
  };

  return {
    hydrate,
    enqueueSheetUpdate,
    flush,
    retryNow,
    clear,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      snapshotListeners.add(listener);
      return () => {
        snapshotListeners.delete(listener);
      };
    },
    onReconciled(listener) {
      reconciledListeners.add(listener);
      return () => {
        reconciledListeners.delete(listener);
      };
    },
    onRejected(listener) {
      rejectedListeners.add(listener);
      return () => {
        rejectedListeners.delete(listener);
      };
    },
    dispose,
  };
}
