import { create } from 'zustand';

import { apiClient, webTokenProvider } from '../lib/apiClient';

interface AuthState {
  isAuthenticated: boolean;
  accessToken: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
  bootstrap: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  webTokenProvider.subscribe((session) => {
    set({
      isAuthenticated: session !== null,
      accessToken: session?.access_token ?? null,
    });
  });

  return {
    isAuthenticated: false,
    accessToken: null,
    login: async (email, password) => {
      const session = await apiClient.auth.login({ email, password });
      webTokenProvider.setSession(session);
    },
    logout: async () => {
      try {
        await apiClient.auth.logout();
      } finally {
        webTokenProvider.clearSession();
      }
    },
    refresh: () => webTokenProvider.refresh(),
    bootstrap: async () => {
      await get().refresh();
    },
  };
});
