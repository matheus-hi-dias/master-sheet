import type { AuthSessionResponse } from '@master-sheet/contracts';

export type SessionListener = (session: AuthSessionResponse | null) => void;

export interface SessionEmitter {
  notify(session: AuthSessionResponse | null): void;
  subscribe(listener: SessionListener): () => void;
}

/**
 * Broadcasts session transitions (`AuthSessionResponse` on sign-in/refresh or
 * `null` on sign-out) to subscribed listeners.
 */
export function createSessionEmitter(): SessionEmitter {
  const listeners = new Set<SessionListener>();

  return {
    notify(session) {
      for (const listener of listeners) {
        listener(session);
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Deduplicates concurrent calls to `task`, sharing the active promise until it
 * settles so subsequent calls start a fresh invocation.
 */
export function singleFlight<T>(task: () => Promise<T>): () => Promise<T> {
  let inFlight: Promise<T> | null = null;

  return () => {
    if (!inFlight) {
      inFlight = Promise.resolve()
        .then(task)
        .finally(() => {
          inFlight = null;
        });
    }
    return inFlight;
  };
}
