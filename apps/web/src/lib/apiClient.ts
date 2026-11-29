import { createApiClient } from '@master-sheet/api-client';
import { createWebTokenProvider } from './tokenProvider';

const DEFAULT_API_BASE_URL = 'http://localhost:3000';

export const webTokenProvider = createWebTokenProvider({
  refreshRequest: () => apiClient.auth.refresh(),
});

export const apiClient = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL || DEFAULT_API_BASE_URL,
  tokenProvider: webTokenProvider,
});
