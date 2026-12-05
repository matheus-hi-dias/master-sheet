import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthSessionResponse } from '@master-sheet/contracts';
import {
  ApiError,
  createApiErrorFormatter,
  createHttpTransport,
  createSessionEmitter,
  DEFAULT_QUERY_RETRY_COUNT,
  formatApiErrorMessage,
  isApiError,
  isAuthRejectionError,
  isRetryableApiError,
  normalizeApiError,
  normalizeBaseUrl,
  shouldRetryApiRequest,
  singleFlight,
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
        message: 'Mapped to INVALID_VALUE',
      },
    ],
  });
  assert.equal(issueError.status, 400);
  assert.deepEqual(issueError.codes, ['FORMULA_SYNTAX', 'INVALID_VALUE']);
  assert.equal(issueError.issues.length, 3);
  assert.equal(issueError.issues[2]?.code, 'INVALID_VALUE');

  const formatted = formatApiErrorMessage(issueError, {
    fallback: 'Fallback',
    translateCode: (code) => `translated:${code}`,
  });
  assert.equal(
    formatted,
    'translated:FORMULA_SYNTAX · translated:INVALID_VALUE',
  );

  const textError = normalizeApiError(502, 'Bad Gateway', 'Gateway Error');
  assert.equal(textError.status, 502);
  assert.equal(textError.message, 'Bad Gateway');

  const emptyError = normalizeApiError(500, null, 'Internal Server Error');
  assert.equal(emptyError.status, 500);
  assert.equal(emptyError.message, 'Internal Server Error');
});

test('normalizeBaseUrl trims trailing slashes in linear time without regex', () => {
  assert.equal(
    normalizeBaseUrl('  https://api.example.com///  '),
    'https://api.example.com',
  );
  assert.equal(
    normalizeBaseUrl('https://api.example.com'),
    'https://api.example.com',
  );
  assert.equal(normalizeBaseUrl('////'), '');

  const longUrl = `https://api.example.com${'/'.repeat(100_000)}`;
  assert.equal(normalizeBaseUrl(longUrl), 'https://api.example.com');
});

test('normalizeApiError preserves password rule codes and createApiErrorFormatter translates them', () => {
  const error = normalizeApiError(400, {
    statusCode: 400,
    message: ['Password too weak'],
    issues: [
      { code: 'MIN_LENGTH', path: ['password'], message: 'Too short' },
      { code: 'LOWERCASE', path: ['password'], message: 'Needs lowercase' },
      { code: 'isEmail', path: ['email'], message: 'Invalid email' },
    ],
  });

  assert.deepEqual(error.codes, ['MIN_LENGTH', 'LOWERCASE', 'INVALID_VALUE']);
  assert.equal(error.issues.length, 3);

  const format = createApiErrorFormatter((key) => `[${key}]`);
  assert.equal(
    format(error, 'Fallback'),
    '[password.MIN_LENGTH] · [password.LOWERCASE] · [issue.INVALID_VALUE]',
  );

  const noCodeError = normalizeApiError(400, { message: 'Plain server error' });
  assert.equal(format(noCodeError, 'Fallback'), 'Plain server error');
  assert.equal(format(null, 'Fallback'), 'Fallback');
});

test('singleFlight deduplicates concurrent calls and resets after settle', async () => {
  let runs = 0;
  let shouldFail = false;

  const task = singleFlight(async () => {
    runs += 1;
    await new Promise((resolve) => setTimeout(resolve, 15));
    if (shouldFail) {
      throw new Error('boom');
    }
    return runs;
  });

  const [a, b, c] = await Promise.all([task(), task(), task()]);
  assert.equal(a, 1);
  assert.equal(b, 1);
  assert.equal(c, 1);
  assert.equal(runs, 1);

  shouldFail = true;
  await assert.rejects(() => Promise.all([task(), task()]), /boom/);
  assert.equal(runs, 2);

  shouldFail = false;
  const afterFailure = await task();
  assert.equal(afterFailure, 3);
});

test('createSessionEmitter notifies subscribers and supports unsubscribing', () => {
  const emitter = createSessionEmitter();
  const seen: Array<string | null> = [];

  const unsubscribe = emitter.subscribe((session) => {
    seen.push(session ? session.access_token : null);
  });

  emitter.notify({
    access_token: 'tok-1',
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'a@b.com',
    },
  });
  emitter.notify(null);
  unsubscribe();
  emitter.notify({
    access_token: 'tok-2',
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'a@b.com',
    },
  });

  assert.deepEqual(seen, ['tok-1', null]);
});

test('isAuthRejectionError identifies only explicit 401/403 ApiError responses', () => {
  assert.equal(
    isAuthRejectionError(normalizeApiError(401, { message: 'Unauthorized' })),
    true,
  );
  assert.equal(
    isAuthRejectionError(normalizeApiError(403, { message: 'Forbidden' })),
    true,
  );
  assert.equal(
    isAuthRejectionError(normalizeApiError(0, { message: 'Network failed' })),
    false,
  );
  assert.equal(
    isAuthRejectionError(normalizeApiError(408, { message: 'Timeout' })),
    false,
  );
  assert.equal(
    isAuthRejectionError(normalizeApiError(429, { message: 'Throttled' })),
    false,
  );
  assert.equal(
    isAuthRejectionError(normalizeApiError(503, { message: 'Unavailable' })),
    false,
  );
  assert.equal(isAuthRejectionError(new Error('plain error')), false);
});

test('isRetryableApiError skips 4xx/429 and caller aborts while retrying 5xx, 408, and network errors', () => {
  for (const status of [400, 401, 403, 404, 429]) {
    assert.equal(
      isRetryableApiError(
        normalizeApiError(status, { message: 'Client error' }),
      ),
      false,
      `expected status ${status} not to retry`,
    );
  }

  for (const status of [0, 408, 500, 502, 503]) {
    assert.equal(
      isRetryableApiError(
        normalizeApiError(status, { message: 'Transient error' }),
      ),
      true,
      `expected status ${status} to retry`,
    );
  }

  assert.equal(
    isRetryableApiError(
      new ApiError({
        status: 0,
        message: 'Request aborted',
        codes: [],
        issues: [],
        aborted: true,
      }),
    ),
    false,
  );
  assert.equal(isRetryableApiError(new Error('Network')), true);
});

test('createHttpTransport marks caller abort as non-retryable and fetch throw as retryable status 0', async () => {
  const provider = new FakeTokenProvider({ accessToken: 'token' });
  const callerController = new AbortController();
  const abortTransport = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl: () => Promise.reject(new Error('DOMException: AbortError')),
  });

  callerController.abort();
  await assert.rejects(
    () => abortTransport('/templates', { signal: callerController.signal }),
    (error: unknown) =>
      isApiError(error) &&
      error.status === 0 &&
      error.aborted === true &&
      isRetryableApiError(error) === false,
  );

  const networkTransport = createHttpTransport({
    baseUrl: 'http://localhost:3000',
    tokenProvider: provider,
    fetchImpl: () => Promise.reject(new TypeError('Failed to fetch')),
  });

  await assert.rejects(
    () => networkTransport('/templates'),
    (error: unknown) =>
      isApiError(error) &&
      error.status === 0 &&
      error.aborted === false &&
      isRetryableApiError(error) === true,
  );
});

test('shouldRetryApiRequest respects maxRetries and retryability', () => {
  const throttled = normalizeApiError(429, { message: 'Throttled' });
  const unavailable = normalizeApiError(503, { message: 'Unavailable' });
  const networkError = new Error('Network');

  assert.equal(shouldRetryApiRequest(0, throttled), false);
  assert.equal(shouldRetryApiRequest(0, unavailable), true);
  assert.equal(shouldRetryApiRequest(1, unavailable), true);
  assert.equal(
    shouldRetryApiRequest(DEFAULT_QUERY_RETRY_COUNT, unavailable),
    false,
  );
  assert.equal(shouldRetryApiRequest(0, networkError), true);
  assert.equal(
    shouldRetryApiRequest(DEFAULT_QUERY_RETRY_COUNT, networkError),
    false,
  );
  assert.equal(shouldRetryApiRequest(1, networkError, 1), false);
});
