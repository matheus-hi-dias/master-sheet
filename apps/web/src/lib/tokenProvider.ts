import type { TokenProvider } from '@master-sheet/api-client';
import type { AuthSessionResponse } from '@master-sheet/contracts';

export type WebSessionListener = (session: AuthSessionResponse | null) => void;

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
  let inFlightRefresh: Promise<boolean> | null = null;
  const listeners = new Set<WebSessionListener>();

  const notify = (session: AuthSessionResponse | null) => {
    for (const listener of listeners) {
      listener(session);
    }
  };

  return {
    platform: 'web',
    credentials: 'include',

    getAccessToken() {
      return accessToken;
    },

    setSession(session) {
      accessToken = session.access_token;
      notify(session);
    },

    clearSession() {
      accessToken = null;
      notify(null);
    },

    refresh() {
      if (!inFlightRefresh) {
        inFlightRefresh = (async () => {
          try {
            const session = await options.refreshRequest();
            accessToken = session.access_token;
            notify(session);
            return true;
          } catch {
            accessToken = null;
            notify(null);
            return false;
          } finally {
            inFlightRefresh = null;
          }
        })();
      }
      return inFlightRefresh;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
