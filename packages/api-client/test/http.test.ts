import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthSessionResponse } from '@master-sheet/contracts';
import {
  ApiError,
  createHttpTransport,
  formatApiErrorMessage,
  isApiError,
  normalizeApiError,
  type ClientPlatform,
  type FetchLike,
  type FetchRequestInitLike,
  type FetchResponseLike,
  type RequestCredentialsMode,
  type TokenProvider,
} from '../src';

interface RecordedCall {
  url: string;
  init: FetchRequestInitLike | undefined;
}

class FakeTokenProvider implements TokenProvider {
  readonly platform: ClientPlatform;
  readonly credentials?: RequestCredentialsMode;
  accessToken: string | null;
  refreshCalls = 0;
  clearedCount = 0;
  private readonly onRefresh?: () => Promise<boolean>;

  constructor(options?: {
    platform?: ClientPlatform;
    credentials?: RequestCredentialsMode;
    accessToken?: string | null;
    onRefresh?: () => Promise<boolean>;
  }) {
    this.platform = options?.platform ?? 'web';
    this.credentials = options?.credentials;
    this.accessToken = options?.accessToken ?? null;
    this.onRefresh = options?.onRefresh;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  setSession(session: AuthSessionResponse): void {
    this.accessToken = session.access_token;
  }

  clearSession(): void {
    this.accessToken = null;
    this.clearedCount += 1;
  }

  async refresh(): Promise<boolean> {
    this.refreshCalls += 1;
    if (this.onRefresh) {
      return this.onRefresh();
    }
    return false;
  }
}

function jsonResponse(
  status: number,
  body: unknown,
  statusText = 'OK',
): FetchResponseLike {
  const serialized = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    async text() {
      return serialized;
    },
  };
}

function emptyResponse(
  status: number,
  statusText = 'No Content',
): FetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    async text() {
      return '';
    },
  };
}

test('attaches Bearer token, x-client-platform, credentials, and normalizes baseUrl', async () => {
  const calls: RecordedCall[] = [];
  const provider = new FakeTokenProvider({
    platform: 'web',
    credentials: 'include',
    accessToken: 'token-123',
  });
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse(200, { ok: true });
  };

  const request = createHttpTransport({
    baseUrl: 'https://api.example.com///',
    tokenProvider: provider,
    fetchImpl,
  });

  const res = await request<{ ok: boolean }>('/templates');
  assert.deepEqual(res, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.example.com/templates');
  assert.equal(calls[0].init?.credentials, 'include');
  assert.equal(calls[0].init?.headers?.Authorization, 'Bearer token-123');
  assert.equal(calls[0].init?.headers?.['x-client-platform'], 'web');
});

test('omits Authorization header when token is null or skipAuth is true', async () => {
  const calls: RecordedCall[] = [];
  const provider = new FakeTokenProvider({
    platform: 'mobile',
    accessToken: 'should-not-be-sent',
  });
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse(200, { ok: true });
  };

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  await request('/auth/login', {
    method: 'POST',
    body: { email: 'a@b.com', password: 'secret' },
    skipAuth: true,
  });

  assert.equal(calls[0].init?.headers?.Authorization, undefined);
  assert.equal(calls[0].init?.headers?.['x-client-platform'], 'mobile');
  assert.equal(calls[0].init?.headers?.['Content-Type'], 'application/json');
  assert.equal(
    calls[0].init?.body,
    JSON.stringify({ email: 'a@b.com', password: 'secret' }),
  );
});

test('deduplicates refresh across concurrent 401 responses and retries all once', async () => {
  const provider = new FakeTokenProvider({
    platform: 'mobile',
    accessToken: 'expired-token',
    onRefresh: async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      provider.accessToken = 'fresh-token';
      return true;
    },
  });

  const seenTokens: string[] = [];
  const fetchImpl: FetchLike = async (_url, init) => {
    const auth = init?.headers?.Authorization ?? '';
    seenTokens.push(auth);
    if (auth === 'Bearer fresh-token') {
      return jsonResponse(200, { ok: true });
    }
    return jsonResponse(401, { message: 'Unauthorized' }, 'Unauthorized');
  };

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  const results = await Promise.all([
    request<{ ok: boolean }>('/templates'),
    request<{ ok: boolean }>('/auth/me'),
    request<{ ok: boolean }>('/templates/abc'),
  ]);

  assert.deepEqual(results, [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal(provider.refreshCalls, 1);
  assert.equal(seenTokens.length, 6);
  assert.equal(
    seenTokens.filter((token) => token === 'Bearer fresh-token').length,
    3,
  );
});

test('staggered 401 finishing after another request refreshed reuses the fresh token without a second refresh', async () => {
  const provider = new FakeTokenProvider({
    platform: 'mobile',
    accessToken: 'expired-token',
    onRefresh: async () => {
      provider.accessToken = 'fresh-token';
      return true;
    },
  });

  let resolveSlow!: (response: FetchResponseLike) => void;
  const fetchImpl: FetchLike = async (url, init) => {
    const auth = init?.headers?.Authorization;
    if (url.endsWith('/slow') && auth === 'Bearer expired-token') {
      return new Promise<FetchResponseLike>((resolve) => {
        resolveSlow = resolve;
      });
    }
    if (auth === 'Bearer fresh-token') {
      return jsonResponse(200, { path: url });
    }
    return jsonResponse(401, { message: 'Expired' }, 'Unauthorized');
  };

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  const slowPromise = request<{ path: string }>('/slow');
  const fastResult = await request<{ path: string }>('/fast');
  assert.equal(fastResult.path, 'http://localhost:3000/fast');
  assert.equal(provider.refreshCalls, 1);

  resolveSlow(jsonResponse(401, { message: 'Expired' }, 'Unauthorized'));
  const slowResult = await slowPromise;
  assert.equal(slowResult.path, 'http://localhost:3000/slow');
  assert.equal(provider.refreshCalls, 1);
});

test('retries at most once if the post-refresh request still returns 401', async () => {
  const provider = new FakeTokenProvider({
    platform: 'web',
    accessToken: 'old-token',
    onRefresh: async () => {
      provider.accessToken = 'new-token';
      return true;
    },
  });

  let fetchCalls = 0;
  const fetchImpl: FetchLike = async () => {
    fetchCalls += 1;
    return jsonResponse(401, { message: 'Still unauthorized' }, 'Unauthorized');
  };

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  await assert.rejects(
    () => request('/templates'),
    (error: unknown) =>
      isApiError(error) &&
      error.status === 401 &&
      error.message === 'Still unauthorized',
  );
  assert.equal(provider.refreshCalls, 1);
  assert.equal(fetchCalls, 2);
});

test('does not retry when refresh returns false or when skipAuth is true', async () => {
  const provider = new FakeTokenProvider({
    platform: 'mobile',
    accessToken: 'old-token',
    onRefresh: async () => false,
  });

  let fetchCalls = 0;
  const fetchImpl: FetchLike = async () => {
    fetchCalls += 1;
    return jsonResponse(
      401,
      { message: 'Invalid credentials.' },
      'Unauthorized',
    );
  };

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  await assert.rejects(
    () => request('/auth/login', { method: 'POST', skipAuth: true }),
    (error: unknown) => isApiError(error) && error.status === 401,
  );
  assert.equal(provider.refreshCalls, 0);
  assert.equal(fetchCalls, 1);

  await assert.rejects(
    () => request('/templates'),
    (error: unknown) => isApiError(error) && error.status === 401,
  );
  assert.equal(provider.refreshCalls, 1);
  assert.equal(fetchCalls, 2);
});

test('resolves 204 No Content to undefined', async () => {
  const provider = new FakeTokenProvider({ accessToken: 'token' });
  const fetchImpl: FetchLike = async () => emptyResponse(204);

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl,
  });

  const result = await request<void>('/templates/abc', { method: 'DELETE' });
  assert.equal(result, undefined);
});

test('aborts request on timeout and throws ApiError with status 408', async () => {
  const provider = new FakeTokenProvider({ accessToken: 'token' });
  const fetchImpl: FetchLike = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new Error('Aborted'));
      });
    });

  const request = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    timeoutMs: 25,
    fetchImpl,
  });

  await assert.rejects(
    () => request('/templates'),
    (error: unknown) =>
      isApiError(error) &&
      error.status === 408 &&
      error.message === 'Request timed out',
  );
});

test('normalizes string, array, structured issues, and non-JSON errors', () => {
  const arrayError = normalizeApiError(400, {
    statusCode: 400,
    message: ['name must not be empty', 'email must be an email'],
    error: 'Bad Request',
  });
  assert.equal(arrayError instanceof ApiError, true);
  assert.equal(arrayError.status, 400);
  assert.equal(
    arrayError.message,
    'name must not be empty, email must be an email',
  );
  assert.deepEqual(arrayError.codes, []);
  assert.deepEqual(arrayError.issues, []);

  const issueError = normalizeApiError(400, {
    statusCode: 400,
    message: 'Template structure validation failed',
    issues: [
      {
        code: 'FORMULA_SYNTAX',
        path: ['tabs', 0, 'sections', 0, 'fields', 1],
        message: 'Bad formula',
      },
      {
        code: 'FORMULA_SYNTAX',
        path: ['tabs', 0, 'sections', 0, 'fields', 2],
        message: 'Duplicate code',
      },
      {
        code: 'UNKNOWN_OR_IGNORED',
        path: [],
        message: 'Ignored',
      },
    ],
  });
  assert.equal(issueError.status, 400);
  assert.deepEqual(issueError.codes, ['FORMULA_SYNTAX']);
  assert.equal(issueError.issues.length, 2);

  const formatted = formatApiErrorMessage(issueError, {
    fallback: 'Fallback',
    translateCode: (code) => `translated:${code}`,
  });
  assert.equal(formatted, 'translated:FORMULA_SYNTAX');

  const textError = normalizeApiError(502, 'Bad Gateway', 'Gateway Error');
  assert.equal(textError.status, 502);
  assert.equal(textError.message, 'Bad Gateway');

  const emptyError = normalizeApiError(500, null, 'Internal Server Error');
  assert.equal(emptyError.status, 500);
  assert.equal(emptyError.message, 'Internal Server Error');
});
