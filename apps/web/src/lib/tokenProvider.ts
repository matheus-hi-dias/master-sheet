import {
  createSessionEmitter,
  isAuthRejectionError,
  singleFlight,
  type SessionListener,
  type TokenProvider,
} from '@master-sheet/api-client';
import type { AuthSessionResponse } from '@master-sheet/contracts';

export type WebSessionListener = SessionListener;

export interface WebTokenProvider extends TokenProvider {
  subscribe(listener: WebSessionListener): () => void;
}

export interface CreateWebTokenProviderOptions {
  refreshRequest: () => Promise<AuthSessionResponse>;
}

export function createWebTokenProvider(
  options: CreateWebTokenProviderOptions,
): WebTokenProvider {
  let accessToken: string | null = null;
  const emitter = createSessionEmitter();

  const refresh = singleFlight(async () => {
    try {
      const session = await options.refreshRequest();
      accessToken = session.access_token;
      emitter.notify(session);
      return true;
    } catch (error) {
      if (isAuthRejectionError(error)) {
        accessToken = null;
        emitter.notify(null);
      }
      return false;
    }
  });

  return {
    platform: 'web',
    credentials: 'include',

    getAccessToken() {
      return accessToken;
    },

    setSession(session) {
      accessToken = session.access_token;
      emitter.notify(session);
    },

    clearSession() {
      accessToken = null;
      emitter.notify(null);
    },

    refresh,
    subscribe: emitter.subscribe,
  };
}
