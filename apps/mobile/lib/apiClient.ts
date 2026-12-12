import { createApiClient } from '@master-sheet/api-client';
import { createMobileTokenProvider } from './tokenProvider';

const DEFAULT_MOBILE_API_URL = 'http://10.0.2.2:3000';

export const mobileTokenProvider = createMobileTokenProvider({
  refreshRequest: (refreshToken) => apiClient.auth.refresh({ refreshToken }),
});

export const apiClient = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL || DEFAULT_MOBILE_API_URL,
  tokenProvider: mobileTokenProvider,
});
