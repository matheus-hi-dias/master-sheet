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
export {
  coalesceUpdateSheetPayloads,
  computeRetryDelayMs,
  createMemoryQueueStorage,
  createOfflineMutationQueue,
  createStaticConnectivityMonitor,
  DEFAULT_OFFLINE_BACKOFF,
  DEFAULT_OFFLINE_QUEUE_STORAGE_KEY,
  isOfflineQueueRetryableError,
  type BackoffOptions,
  type ConnectivityListener,
  type ConnectivityMonitor,
  type EnqueueSheetUpdateResult,
  type OfflineMutationQueue,
  type OfflineMutationQueueOptions,
  type OfflineQueueRejectedEvent,
  type OfflineQueueReconciledEvent,
  type OfflineQueueSnapshot,
  type OfflineQueueStorage,
  type QueuedMutation,
} from './offline-queue';
