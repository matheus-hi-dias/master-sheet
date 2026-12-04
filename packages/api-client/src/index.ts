export {
  createApiClient,
  type ApiClient,
  type CreateApiClientOptions,
} from './client';
export {
  createAuthEndpoints,
  type ActiveUserResponse,
  type AuthEndpoints,
  type AuthRegisterResponse,
  type LoginPayload,
  type LogoutPayload,
  type RefreshPayload,
  type RegisterPayload,
  type ResendVerificationPayload,
  type VerifyEmailPayload,
} from './endpoints/auth';
export {
  createSheetsEndpoints,
  DEFAULT_SHEETS_LIMIT,
  DEFAULT_SHEETS_PAGE,
  type ListSheetsParams,
  type SheetsEndpoints,
} from './endpoints/sheets';
export {
  createTagsEndpoints,
  type ListTagsParams,
  type TagsEndpoints,
} from './endpoints/tags';
export {
  createTemplatesEndpoints,
  DEFAULT_TEMPLATES_LIMIT,
  DEFAULT_TEMPLATES_PAGE,
  DEFAULT_TEMPLATES_SCOPE,
  type ListTemplatesParams,
  type TemplateScope,
  type TemplatesEndpoints,
} from './endpoints/templates';
export {
  ApiError,
  createApiErrorFormatter,
  DEFAULT_QUERY_RETRY_COUNT,
  formatApiErrorMessage,
  isApiError,
  isAuthRejectionError,
  isRetryableApiError,
  normalizeApiError,
  shouldRetryApiRequest,
  type ApiErrorShape,
} from './errors';
export {
  createHttpTransport,
  DEFAULT_TIMEOUT_MS,
  normalizeBaseUrl,
  type FetchLike,
  type FetchRequestInitLike,
  type FetchResponseLike,
  type HttpMethod,
  type HttpTransportConfig,
  type RequestFn,
  type RequestOptions,
} from './http';
export type {
  ClientPlatform,
  RequestCredentialsMode,
  TokenProvider,
} from './provider';
export { buildQueryString, withQuery, type QueryParamValue } from './query';
export {
  createSessionEmitter,
  singleFlight,
  type SessionEmitter,
  type SessionListener,
} from './session';
