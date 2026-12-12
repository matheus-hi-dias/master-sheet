import assert from 'node:assert/strict';
import test from 'node:test';
import type { SheetDetail } from '@master-sheet/contracts';
import {
  ApiError,
  coalesceUpdateSheetPayloads,
  computeRetryDelayMs,
  createMemoryQueueStorage,
  createOfflineMutationQueue,
  createStaticConnectivityMonitor,
  isOfflineQueueRetryableError,
  type OfflineQueueSnapshot,
  type QueuedMutation,
} from '../src';

function makeSheetFixture(
  id: string,
  overrides: Partial<SheetDetail> = {},
): SheetDetail {
  return {
    id,
    character: overrides.character ?? 'Gandalf',
    data: overrides.data ?? { str: 10 },
    computed: overrides.computed ?? {},
    userId: '00000000-0000-4000-8000-000000000010',
    templateId: '00000000-0000-4000-8000-000000000020',
    tags: overrides.tags ?? [],
    template: {
      id: '00000000-0000-4000-8000-000000000020',
      name: 'D&D 5e',
      system: 'dnd5e',
      version: 1,
      structure: { system: 'dnd5e', version: 1, tabs: [] },
    },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('computeRetryDelayMs computes deterministic exponential backoff capped at maxDelayMs', () => {
  assert.equal(computeRetryDelayMs(1), 1000);
  assert.equal(computeRetryDelayMs(2), 2000);
  assert.equal(computeRetryDelayMs(3), 4000);
  assert.equal(computeRetryDelayMs(4), 8000);
  assert.equal(computeRetryDelayMs(5), 16000);
  assert.equal(computeRetryDelayMs(6), 30000);
  assert.equal(
    computeRetryDelayMs(3, { baseDelayMs: 500, factor: 3, maxDelayMs: 4000 }),
    4000,
  );
});

test('isOfflineQueueRetryableError retries only transport/timeout/5xx ApiErrors', () => {
  assert.equal(
    isOfflineQueueRetryableError(
      new ApiError({ status: 0, message: 'Network', codes: [], issues: [] }),
    ),
    true,
  );
  assert.equal(
    isOfflineQueueRetryableError(
      new ApiError({ status: 408, message: 'Timeout', codes: [], issues: [] }),
    ),
    true,
  );
  assert.equal(
    isOfflineQueueRetryableError(
      new ApiError({
        status: 503,
        message: 'Unavailable',
        codes: [],
        issues: [],
      }),
    ),
    true,
  );
  assert.equal(
    isOfflineQueueRetryableError(
      new ApiError({
        status: 0,
        message: 'Aborted',
        codes: [],
        issues: [],
        aborted: true,
      }),
    ),
    false,
  );
  for (const status of [400, 401, 403, 404, 409, 422, 429]) {
    assert.equal(
      isOfflineQueueRetryableError(
        new ApiError({
          status,
          message: 'Client error',
          codes: [],
          issues: [],
        }),
      ),
      false,
    );
  }
  assert.equal(isOfflineQueueRetryableError(new Error('Unexpected')), false);
});

test('coalesceUpdateSheetPayloads shallow-merges data and updates character/tags', () => {
  const merged = coalesceUpdateSheetPayloads(
    { character: 'Old', data: { str: 10, dex: 12 }, tags: ['a'] },
    { data: { str: 16, hp: 30 }, tags: ['b', 'c'] },
  );

  assert.deepEqual(merged, {
    character: 'Old',
    data: { str: 16, dex: 12, hp: 30 },
    tags: ['b', 'c'],
  });
});

test('queues and coalesces offline edits per sheetId, persists to storage, and drains FIFO on reconnect', async () => {
  const storage = createMemoryQueueStorage();
  const connectivity = createStaticConnectivityMonitor(false);
  const executed: Array<{ id: string; payload: QueuedMutation['payload'] }> =
    [];
  const reconciled: string[] = [];
  let clock = 1000;

  const queue = createOfflineMutationQueue({
    storage,
    connectivity,
    now: () => clock,
    backoff: { baseDelayMs: 50, factor: 2, maxDelayMs: 200, maxAttempts: 3 },
    executor: async (mutation) => {
      executed.push({ id: mutation.resourceId, payload: mutation.payload });
      return makeSheetFixture(mutation.resourceId, {
        character: mutation.payload.character ?? 'Gandalf',
        data: mutation.payload.data ?? {},
      });
    },
    onReconciled: (event) => {
      reconciled.push(event.result.id);
    },
  });

  await queue.hydrate();
  const res1 = await queue.enqueueSheetUpdate('sheet-1', { data: { str: 14 } });
  clock += 10;
  const res2 = await queue.enqueueSheetUpdate('sheet-1', {
    character: 'Mithrandir',
    data: { dex: 16 },
  });
  clock += 10;
  const res3 = await queue.enqueueSheetUpdate('sheet-2', { data: { hp: 25 } });

  assert.equal(res1.status, 'queued');
  assert.equal(res2.status, 'queued');
  assert.equal(res3.status, 'queued');
  assert.equal(executed.length, 0);

  const snapshot = queue.getSnapshot();
  assert.equal(snapshot.isOnline, false);
  assert.equal(snapshot.pendingCount, 2);
  assert.deepEqual(snapshot.items[0].payload, {
    character: 'Mithrandir',
    data: { str: 14, dex: 16 },
  });

  // Hydrating a second queue from the same storage recovers persisted items.
  const queue2 = createOfflineMutationQueue({
    storage,
    connectivity: createStaticConnectivityMonitor(false),
    executor: async (m) => makeSheetFixture(m.resourceId),
  });
  await queue2.hydrate();
  assert.equal(queue2.getSnapshot().pendingCount, 2);
  queue2.dispose();

  // Reconnect triggers automatic FIFO drain & reconciliation.
  connectivity.setOnline(true);
  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.deepEqual(
    executed.map((item) => item.id),
    ['sheet-1', 'sheet-2'],
  );
  assert.deepEqual(reconciled, ['sheet-1', 'sheet-2']);
  assert.equal(queue.getSnapshot().pendingCount, 0);
  assert.equal(queue.getSnapshot().isOnline, true);

  queue.dispose();
});

test('immediately rejects 4xx/conflict errors without queueing and dequeues 4xx on background flush', async () => {
  const storage = createMemoryQueueStorage();
  const connectivity = createStaticConnectivityMonitor(true);
  const rejectedIds: string[] = [];

  let mode: 'conflict' | 'network' | 'ok' = 'conflict';
  const queue = createOfflineMutationQueue({
    storage,
    connectivity,
    backoff: {
      baseDelayMs: 5000,
      factor: 2,
      maxDelayMs: 10000,
      maxAttempts: 3,
    },
    executor: async (mutation) => {
      if (mode === 'conflict') {
        throw new ApiError({
          status: 409,
          message: 'Conflict',
          codes: [],
          issues: [],
        });
      }
      if (mode === 'network') {
        throw new ApiError({
          status: 503,
          message: 'Server busy',
          codes: [],
          issues: [],
        });
      }
      return makeSheetFixture(mutation.resourceId, {
        data: mutation.payload.data ?? {},
      });
    },
    onRejected: (event) => {
      rejectedIds.push(event.mutation.resourceId);
    },
  });

  await queue.hydrate();

  await assert.rejects(
    () => queue.enqueueSheetUpdate('sheet-1', { data: { str: 99 } }),
    (err: unknown) => err instanceof ApiError && err.status === 409,
  );
  assert.equal(queue.getSnapshot().pendingCount, 0);

  // Retryable 503 queues mutation; subsequent 409 during retryNow dequeues + emits onRejected.
  mode = 'network';
  const queuedResult = await queue.enqueueSheetUpdate('sheet-1', {
    data: { str: 15 },
  });
  assert.equal(queuedResult.status, 'queued');
  assert.equal(queue.getSnapshot().pendingCount, 1);

  mode = 'conflict';
  await queue.retryNow();
  assert.equal(queue.getSnapshot().pendingCount, 0);
  assert.deepEqual(rejectedIds, ['sheet-1']);

  queue.dispose();
});

test('retryNow resets exhausted attempts and clear removes storage and pending timers', async () => {
  const storage = createMemoryQueueStorage();
  const connectivity = createStaticConnectivityMonitor(true);
  let attempts = 0;

  const queue = createOfflineMutationQueue({
    storage,
    connectivity,
    backoff: { baseDelayMs: 10, factor: 2, maxDelayMs: 40, maxAttempts: 2 },
    executor: async (mutation) => {
      attempts += 1;
      if (attempts <= 2) {
        throw new ApiError({
          status: 502,
          message: 'Bad Gateway',
          codes: [],
          issues: [],
        });
      }
      return makeSheetFixture(mutation.resourceId);
    },
  });

  await queue.hydrate();
  const res = await queue.enqueueSheetUpdate('sheet-1', { data: { str: 12 } });
  assert.equal(res.status, 'queued');

  // Wait for automatic retry to exhaust maxAttempts=2.
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(attempts, 2);
  assert.equal(queue.getSnapshot().pendingCount, 1);
  assert.equal(queue.getSnapshot().failedCount, 1);

  // Manual retryNow succeeds on 3rd attempt.
  await queue.retryNow();
  assert.equal(attempts, 3);
  assert.equal(queue.getSnapshot().pendingCount, 0);
  assert.equal(queue.getSnapshot().failedCount, 0);

  // Queue while offline, then clear() removes persisted storage.
  connectivity.setOnline(false);
  await queue.enqueueSheetUpdate('sheet-2', { data: { hp: 10 } });
  assert.equal(queue.getSnapshot().pendingCount, 1);
  assert.notEqual(storage.getItem('master-sheet:offline-queue:v1'), null);

  await queue.clear();
  assert.equal(queue.getSnapshot().pendingCount, 0);
  assert.equal(storage.getItem('master-sheet:offline-queue:v1'), null);

  queue.dispose();
});

test('recovers safely from corrupted storage JSON and maintains referentially stable snapshots', async () => {
  const storage = createMemoryQueueStorage();
  storage.setItem('master-sheet:offline-queue:v1', '{corrupt-json');
  const connectivity = createStaticConnectivityMonitor(true);

  const queue = createOfflineMutationQueue({
    storage,
    connectivity,
    executor: async (m) => makeSheetFixture(m.resourceId),
  });

  await queue.hydrate();
  const snapA: OfflineQueueSnapshot = queue.getSnapshot();
  const snapB: OfflineQueueSnapshot = queue.getSnapshot();
  assert.equal(snapA, snapB);
  assert.equal(snapA.pendingCount, 0);

  queue.dispose();
});
