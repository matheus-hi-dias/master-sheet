import * as SecureStore from 'expo-secure-store';
import type { TokenProvider } from '@master-sheet/api-client';
import type { AuthSessionResponse } from '@master-sheet/contracts';

export const REFRESH_TOKEN_STORAGE_KEY = 'master-sheet-refresh-token';
export const LEGACY_ACCESS_TOKEN_KEY = 'master-sheet-jwt';

export interface SecureStorageAdapter {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export type MobileSessionListener = (
  session: AuthSessionResponse | null,
) => void;

export interface MobileTokenProvider extends TokenProvider {
  subscribe(listener: MobileSessionListener): () => void;
  getStoredRefreshToken(): Promise<string | null>;
}

export interface CreateMobileTokenProviderOptions {
  refreshRequest: (refreshToken: string) => Promise<AuthSessionResponse>;
  storage?: SecureStorageAdapter;
}

export function createMobileTokenProvider(
  options: CreateMobileTokenProviderOptions,
): MobileTokenProvider {
  const storage = options.storage ?? SecureStore;
  let accessToken: string | null = null;
  let inFlightRefresh: Promise<boolean> | null = null;
  const listeners = new Set<MobileSessionListener>();

  const notify = (session: AuthSessionResponse | null) => {
    for (const listener of listeners) {
      listener(session);
    }
  };

  const clearLegacyAccessToken = async () => {
    try {
      await storage.deleteItemAsync(LEGACY_ACCESS_TOKEN_KEY);
    } catch {
      // Best-effort cleanup of legacy access-token storage.
    }
  };

  const clearSession = async () => {
    accessToken = null;
    await Promise.all([
      storage.deleteItemAsync(REFRESH_TOKEN_STORAGE_KEY).catch(() => undefined),
      clearLegacyAccessToken(),
    ]);
    notify(null);
  };

  const setSession = async (session: AuthSessionResponse) => {
    accessToken = session.access_token;
    if (session.refresh_token) {
      await storage.setItemAsync(
        REFRESH_TOKEN_STORAGE_KEY,
        session.refresh_token,
      );
    }
    await clearLegacyAccessToken();
    notify(session);
  };

  return {
    platform: 'mobile',

    getAccessToken() {
      return accessToken;
    },

    setSession,

    clearSession,

    getStoredRefreshToken() {
      return storage.getItemAsync(REFRESH_TOKEN_STORAGE_KEY);
    },

    refresh() {
      if (!inFlightRefresh) {
        inFlightRefresh = (async () => {
          try {
            const refreshToken = await storage.getItemAsync(
              REFRESH_TOKEN_STORAGE_KEY,
            );
            if (!refreshToken) {
              await clearSession();
              return false;
            }

            const session = await options.refreshRequest(refreshToken);
            await setSession(session);
            return true;
          } catch {
            await clearSession();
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
