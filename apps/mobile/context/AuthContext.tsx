import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthUserResponse } from '@master-sheet/contracts';
import { apiClient, mobileTokenProvider } from '@/lib/apiClient';
import { mobileOfflineQueue } from '@/lib/offlineQueue';

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: AuthUserResponse | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<AuthUserResponse | null>(null);
  const wasAuthenticatedRef = useRef(false);
  const loggingOutRef = useRef(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribe = mobileTokenProvider.subscribe((session) => {
      if (session) {
        wasAuthenticatedRef.current = true;
        setUser(session.user);
        setIsAuthenticated(true);
        void mobileOfflineQueue.hydrate();
        return;
      }

      const wasAuthenticated = wasAuthenticatedRef.current;
      wasAuthenticatedRef.current = false;
      setUser(null);
      setIsAuthenticated(false);

      if (wasAuthenticated) {
        queryClient.clear();
        void mobileOfflineQueue.clear();
        if (!loggingOutRef.current) {
          router.replace('/login');
        }
      }
    });

    return unsubscribe;
  }, [queryClient, router]);

  const refresh = useCallback(() => mobileTokenProvider.refresh(), []);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        await refresh();
      } catch (err) {
        console.log('Error restoring mobile session', err);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void bootstrap();

    return () => {
      active = false;
    };
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiClient.auth.login({ email, password });
      await mobileTokenProvider.setSession(session);
      router.replace('/(tabs)');
    },
    [router],
  );

  const logout = useCallback(async () => {
    loggingOutRef.current = true;
    try {
      const refreshToken = await mobileTokenProvider.getStoredRefreshToken();
      await apiClient.auth
        .logout(refreshToken ? { refreshToken } : {})
        .catch(() => undefined);
    } finally {
      await mobileOfflineQueue.clear();
      await mobileTokenProvider.clearSession();
      queryClient.clear();
      loggingOutRef.current = false;
      router.replace('/login');
    }
  }, [queryClient, router]);

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isLoading, user, login, logout, refresh }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
