import { ApiError, normalizeApiError } from './errors';
import type { RequestCredentialsMode, TokenProvider } from './provider';
import { withQuery, type QueryParamValue } from './query';

export const DEFAULT_TIMEOUT_MS = 15_000;

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  query?: Record<string, QueryParamValue>;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Omit Bearer header and skip 401 refresh-retry (used for public auth routes). */
  skipAuth?: boolean;
}

export interface FetchResponseLike {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText: string;
  text(): Promise<string>;
}

export interface FetchRequestInitLike {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  credentials?: RequestCredentialsMode;
  signal?: AbortSignal;
}

export type FetchLike = (
  input: string,
  init?: FetchRequestInitLike,
) => Promise<FetchResponseLike>;

export interface HttpTransportConfig {
  baseUrl: string;
  tokenProvider: TokenProvider;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export type RequestFn = <T>(
  path: string,
  options?: RequestOptions,
) => Promise<T>;

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

async function parseResponseBody(
  response: FetchResponseLike,
): Promise<unknown> {
  const raw = await response.text();
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

export function createHttpTransport(config: HttpTransportConfig): RequestFn {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const defaultTimeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl: FetchLike =
    config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  let inFlightRefresh: Promise<boolean> | null = null;

  const refreshOnce = (): Promise<boolean> => {
    if (!inFlightRefresh) {
      inFlightRefresh = Promise.resolve()
        .then(() => config.tokenProvider.refresh())
        .catch(() => false)
        .finally(() => {
          inFlightRefresh = null;
        });
    }
    return inFlightRefresh;
  };

  return async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const execute = async (isRetry: boolean): Promise<T> => {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const url = withQuery(`${baseUrl}${normalizedPath}`, options.query);
      const method = options.method ?? 'GET';

      const headers: Record<string, string> = {
        Accept: 'application/json',
        'x-client-platform': config.tokenProvider.platform,
        ...(options.headers ?? {}),
      };

      let body: string | undefined;
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(options.body);
      }

      const sentToken = options.skipAuth
        ? null
        : config.tokenProvider.getAccessToken();
      if (sentToken) {
        headers.Authorization = `Bearer ${sentToken}`;
      }

      const controller = new AbortController();
      const effectiveTimeoutMs = options.timeoutMs ?? defaultTimeoutMs;
      let timedOut = false;
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

      if (effectiveTimeoutMs > 0) {
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, effectiveTimeoutMs);
      }

      const callerSignal = options.signal;
      const onCallerAbort = () => {
        controller.abort();
      };

      if (callerSignal) {
        if (callerSignal.aborted) {
          controller.abort();
        } else {
          callerSignal.addEventListener('abort', onCallerAbort, { once: true });
        }
      }

      let response: FetchResponseLike;
      try {
        response = await fetchImpl(url, {
          method,
          headers,
          body,
          credentials: config.tokenProvider.credentials,
          signal: controller.signal,
        });
      } catch (error) {
        if (timedOut) {
          throw new ApiError({
            status: 408,
            message: 'Request timed out',
            codes: [],
            issues: [],
          });
        }
        if (callerSignal?.aborted) {
          throw new ApiError({
            status: 0,
            message: 'Request aborted',
            codes: [],
            issues: [],
          });
        }
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'Network request failed';
        throw new ApiError({
          status: 0,
          message,
          codes: [],
          issues: [],
        });
      } finally {
        if (timeoutHandle !== undefined) {
          clearTimeout(timeoutHandle);
        }
        if (callerSignal) {
          callerSignal.removeEventListener('abort', onCallerAbort);
        }
      }

      if (response.status === 401 && !options.skipAuth && !isRetry) {
        const currentToken = config.tokenProvider.getAccessToken();
        if (currentToken && currentToken !== sentToken) {
          return execute(true);
        }

        const refreshed = await refreshOnce();
        if (refreshed) {
          return execute(true);
        }
      }

      if (!response.ok) {
        const errorBody = await parseResponseBody(response);
        throw normalizeApiError(
          response.status,
          errorBody,
          response.statusText || 'Request failed',
        );
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const data = await parseResponseBody(response);
      return (data === null ? undefined : data) as T;
    };

    return execute(false);
  };
}
