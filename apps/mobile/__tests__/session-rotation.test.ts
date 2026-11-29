import {
  createApiClient,
  isApiError,
  type FetchLike,
  type FetchResponseLike,
} from '@master-sheet/api-client';
import {
  createMobileTokenProvider,
  LEGACY_ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  type SecureStorageAdapter,
} from '@/lib/tokenProvider';

function createMemorySecureStore(
  initial: Record<string, string> = {},
): SecureStorageAdapter & { entries: Map<string, string> } {
  const entries = new Map<string, string>(Object.entries(initial));
  return {
    entries,
    async getItemAsync(key) {
      return entries.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      entries.set(key, value);
    },
    async deleteItemAsync(key) {
      entries.delete(key);
    },
  };
}

function jsonResponse(status: number, body: unknown): FetchResponseLike {
  const payload = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 || status === 201 ? 'OK' : 'Unauthorized',
    async text() {
      return payload;
    },
  };
}

interface MockServerState {
  sequence: number;
  activeAccessToken: string;
  activeRefreshToken: string;
  usedRefreshTokens: Set<string>;
  revokedAll: boolean;
  refreshCalls: number;
  platformHeaders: string[];
}

function createStatefulRotationFetch(state: MockServerState): FetchLike {
  const user = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'hero@master-sheet.dev',
    name: 'Aragorn',
    emailVerified: true,
  };

  return async (url, init) => {
    const platform = init?.headers?.['x-client-platform'] ?? '';
    state.platformHeaders.push(platform);

    if (url.endsWith('/auth/login') && init?.method === 'POST') {
      if (platform !== 'mobile') {
        return jsonResponse(400, { message: 'Expected mobile platform' });
      }
      state.activeAccessToken = `access-${++state.sequence}`;
      state.activeRefreshToken = `refresh-${state.sequence}`;
      state.revokedAll = false;
      return jsonResponse(201, {
        access_token: state.activeAccessToken,
        refresh_token: state.activeRefreshToken,
        user,
      });
    }

    if (url.endsWith('/auth/refresh') && init?.method === 'POST') {
      state.refreshCalls += 1;
      const body = init?.body
        ? (JSON.parse(init.body) as { refreshToken?: string })
        : {};
      const presented = body.refreshToken;

      if (
        !presented ||
        state.revokedAll ||
        state.usedRefreshTokens.has(presented) ||
        presented !== state.activeRefreshToken
      ) {
        if (presented && state.usedRefreshTokens.has(presented)) {
          state.revokedAll = true;
        }
        return jsonResponse(401, { message: 'Invalid refresh token.' });
      }

      state.usedRefreshTokens.add(presented);
      state.activeAccessToken = `access-${++state.sequence}`;
      state.activeRefreshToken = `refresh-${state.sequence}`;
      return jsonResponse(201, {
        access_token: state.activeAccessToken,
        refresh_token: state.activeRefreshToken,
        user,
      });
    }

    const auth = init?.headers?.Authorization;
    if (state.revokedAll || auth !== `Bearer ${state.activeAccessToken}`) {
      return jsonResponse(401, { message: 'Unauthorized' });
    }

    if (url.includes('/templates')) {
      return jsonResponse(200, {
        data: [],
        meta: { total: 0, page: 1, limit: 12, totalPages: 0 },
      });
    }

    if (url.endsWith('/auth/me')) {
      return jsonResponse(200, {
        userId: user.id,
        email: user.email,
      });
    }

    return jsonResponse(200, { ok: true });
  };
}

function createTestClient(
  storage: SecureStorageAdapter,
  serverState: MockServerState,
) {
  const tokenProvider = createMobileTokenProvider({
    storage,
    refreshRequest: (refreshToken) => client.auth.refresh({ refreshToken }),
  });
  const client = createApiClient({
    baseUrl: 'http://10.0.2.2:3000',
    tokenProvider,
    fetchImpl: createStatefulRotationFetch(serverState),
  });
  return { client, tokenProvider };
}

describe('Mobile session rotation integration', () => {
  it('stores only the refresh token, restores on bootstrap, and survives access-token expiry via single-use rotation', async () => {
    const serverState: MockServerState = {
      sequence: 1,
      activeAccessToken: 'access-initial',
      activeRefreshToken: 'refresh-initial',
      usedRefreshTokens: new Set(),
      revokedAll: false,
      refreshCalls: 0,
      platformHeaders: [],
    };
    const storage = createMemorySecureStore({
      [LEGACY_ACCESS_TOKEN_KEY]: 'legacy-access-should-be-purged',
    });

    const { client, tokenProvider } = createTestClient(storage, serverState);

    // 1. Login keeps access token in memory and persists only refresh token.
    const session = await client.auth.login({
      email: 'hero@master-sheet.dev',
      password: 'Password1!',
    });
    await tokenProvider.setSession(session);

    expect(tokenProvider.getAccessToken()).toBe(serverState.activeAccessToken);
    expect(storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)).toBe(
      serverState.activeRefreshToken,
    );
    expect(storage.entries.has(LEGACY_ACCESS_TOKEN_KEY)).toBe(false);

    // 2. Simulate app restart (new in-memory provider reading existing SecureStore).
    const persistedRefresh = storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)!;
    const { client: restartedClient, tokenProvider: restartedProvider } =
      createTestClient(storage, serverState);

    expect(restartedProvider.getAccessToken()).toBeNull();
    const restored = await restartedProvider.refresh();
    expect(restored).toBe(true);
    expect(restartedProvider.getAccessToken()).toBe(
      serverState.activeAccessToken,
    );
    expect(storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)).toBe(
      serverState.activeRefreshToken,
    );
    expect(storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)).not.toBe(
      persistedRefresh,
    );

    // 3. Simulate access token expiry on the server; single request rotates and retries.
    serverState.activeAccessToken = 'server-rotated-away';
    const list = await restartedClient.templates.list();
    expect(list.data).toEqual([]);
    expect(serverState.refreshCalls).toBe(2);

    // 4. Concurrent 401s perform only ONE refresh (preventing single-use replay revocation).
    serverState.activeAccessToken = 'server-expired-again';
    const [templatesRes, meRes] = await Promise.all([
      restartedClient.templates.list(),
      restartedClient.auth.me(),
    ]);
    expect(templatesRes.meta.total).toBe(0);
    expect(meRes.email).toBe('hero@master-sheet.dev');
    expect(serverState.refreshCalls).toBe(3);
    expect(serverState.revokedAll).toBe(false);

    // 5. Rejected refresh clears SecureStore and in-memory access token.
    serverState.activeAccessToken = 'server-expired-final';
    serverState.activeRefreshToken = 'revoked-on-server';
    let rejectedError: unknown;
    try {
      await restartedClient.templates.list();
    } catch (err) {
      rejectedError = err;
    }
    expect(isApiError(rejectedError)).toBe(true);
    expect(rejectedError).toMatchObject({ status: 401 });
    expect(restartedProvider.getAccessToken()).toBeNull();
    expect(storage.entries.has(REFRESH_TOKEN_STORAGE_KEY)).toBe(false);
    expect(
      serverState.platformHeaders.every((header) => header === 'mobile'),
    ).toBe(true);
  });

  it('preserves SecureStore refresh token on transient network or 5xx failures', async () => {
    const storage = createMemorySecureStore({
      [REFRESH_TOKEN_STORAGE_KEY]: 'valid-refresh-token',
    });

    let mode: 'network-error' | 'server-503' = 'network-error';
    const tokenProvider = createMobileTokenProvider({
      storage,
      refreshRequest: (refreshToken) => client.auth.refresh({ refreshToken }),
    });
    const client = createApiClient({
      baseUrl: 'http://10.0.2.2:3000',
      tokenProvider,
      fetchImpl: async () => {
        if (mode === 'network-error') {
          throw new Error('Network request failed');
        }
        return jsonResponse(503, { message: 'Service Unavailable' });
      },
    });

    expect(await tokenProvider.refresh()).toBe(false);
    expect(storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)).toBe(
      'valid-refresh-token',
    );

    mode = 'server-503';
    expect(await tokenProvider.refresh()).toBe(false);
    expect(storage.entries.get(REFRESH_TOKEN_STORAGE_KEY)).toBe(
      'valid-refresh-token',
    );
  });
});
