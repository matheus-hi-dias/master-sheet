import { createAuthEndpoints, type AuthEndpoints } from './endpoints/auth';
import {
  createTemplatesEndpoints,
  type TemplatesEndpoints,
} from './endpoints/templates';
import { createHttpTransport, type FetchLike, type RequestFn } from './http';
import type { TokenProvider } from './provider';

export interface CreateApiClientOptions {
  baseUrl: string;
  tokenProvider: TokenProvider;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export interface ApiClient {
  readonly request: RequestFn;
  readonly auth: AuthEndpoints;
  readonly templates: TemplatesEndpoints;
}

export function createApiClient(options: CreateApiClientOptions): ApiClient {
  const request = createHttpTransport({
    baseUrl: options.baseUrl,
    tokenProvider: options.tokenProvider,
    timeoutMs: options.timeoutMs,
    fetchImpl: options.fetchImpl,
  });

  return {
    request,
    auth: createAuthEndpoints(request),
    templates: createTemplatesEndpoints(request),
  };
}
