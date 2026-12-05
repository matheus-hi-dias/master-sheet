import {
  apiErrorMessageKey,
  toApiErrorCode,
  type ApiErrorCode,
  type ApiValidationIssue,
  type MessageKey,
} from '@master-sheet/contracts';

export interface ApiErrorShape {
  readonly status: number;
  readonly message: string;
  readonly codes: ApiErrorCode[];
  readonly issues: ApiValidationIssue[];
  readonly aborted?: boolean;
}

/**
 * Normalized API error produced by the shared HTTP transport.
 */
export class ApiError extends Error implements ApiErrorShape {
  readonly status: number;
  readonly codes: ApiErrorCode[];
  readonly issues: ApiValidationIssue[];
  readonly aborted: boolean;

  constructor(shape: ApiErrorShape) {
    super(shape.message);
    this.name = 'ApiError';
    this.status = shape.status;
    this.codes = shape.codes;
    this.issues = shape.issues;
    this.aborted = shape.aborted ?? false;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/**
 * Returns true only when the server explicitly rejected authentication
 * credentials (`401` or `403`), never on transient network or `5xx` errors.
 */
export function isAuthRejectionError(error: unknown): boolean {
  return isApiError(error) && (error.status === 401 || error.status === 403);
}

export const DEFAULT_QUERY_RETRY_COUNT = 2;

/**
 * Returns true for server (`5xx`), timeout (`408`), and non-aborted transport
 * network errors (`status === 0` or plain Errors), and false for caller aborts
 * or client rejections (`4xx`, including `429`).
 */
export function isRetryableApiError(error: unknown): boolean {
  if (isApiError(error)) {
    if (error.aborted) {
      return false;
    }

    return error.status === 0 || error.status === 408 || error.status >= 500;
  }

  return true;
}

/**
 * Shared React Query retry predicate that bounds retries and skips `4xx`/`429`.
 */
export function shouldRetryApiRequest(
  failureCount: number,
  error: unknown,
  maxRetries = DEFAULT_QUERY_RETRY_COUNT,
): boolean {
  if (failureCount >= maxRetries) {
    return false;
  }

  return isRetryableApiError(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractMessage(body: unknown, fallbackMessage: string): string {
  if (typeof body === 'string') {
    const trimmed = body.trim();
    return trimmed || fallbackMessage;
  }

  if (!isRecord(body)) {
    return fallbackMessage;
  }

  if (typeof body.message === 'string' && body.message.trim().length > 0) {
    return body.message;
  }

  if (Array.isArray(body.message)) {
    const parts = body.message.filter(
      (part): part is string =>
        typeof part === 'string' && part.trim().length > 0,
    );
    if (parts.length > 0) {
      return parts.join(', ');
    }
  }

  if (typeof body.error === 'string' && body.error.trim().length > 0) {
    return body.error;
  }

  return fallbackMessage;
}

function extractIssues(body: unknown): {
  issues: ApiValidationIssue[];
  codes: ApiErrorCode[];
} {
  if (!isRecord(body) || !Array.isArray(body.issues)) {
    return { issues: [], codes: [] };
  }

  const issues: ApiValidationIssue[] = [];
  const codes: ApiErrorCode[] = [];
  const seenCodes = new Set<ApiErrorCode>();

  for (const item of body.issues) {
    if (!isRecord(item)) {
      continue;
    }

    if (typeof item.code !== 'string' || item.code.trim().length === 0) {
      continue;
    }

    const code = toApiErrorCode(item.code);
    const message = typeof item.message === 'string' ? item.message : '';
    const path = Array.isArray(item.path)
      ? item.path.filter(
          (segment): segment is string | number =>
            typeof segment === 'string' || typeof segment === 'number',
        )
      : [];

    issues.push({
      code,
      path,
      message,
    });

    if (!seenCodes.has(code)) {
      seenCodes.add(code);
      codes.push(code);
    }
  }

  return { issues, codes };
}

/**
 * Normalizes any non-2xx API payload into a single `ApiError` shape.
 */
export function normalizeApiError(
  status: number,
  body: unknown,
  fallbackMessage = 'Request failed',
): ApiError {
  const message = extractMessage(body, fallbackMessage);
  const { issues, codes } = extractIssues(body);

  return new ApiError({
    status,
    message,
    codes,
    issues,
  });
}

/**
 * Resolves a display string from an unknown thrown value using issue codes first
 * when a translator is supplied, then server message, then `fallback`.
 */
export function formatApiErrorMessage(
  error: unknown,
  options: {
    fallback: string;
    translateCode?: (code: ApiErrorCode) => string;
  },
): string {
  if (isApiError(error)) {
    if (options.translateCode && error.codes.length > 0) {
      return error.codes
        .map((code) => options.translateCode!(code))
        .join(' · ');
    }
    return error.message || options.fallback;
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return options.fallback;
}

/**
 * Binds an application's `MessageKey` catalog translator to produce a concise
 * `(error, fallback) => string` helper for UI call sites.
 */
export function createApiErrorFormatter(
  translate: (key: MessageKey) => string,
): (error: unknown, fallback: string) => string {
  return (error: unknown, fallback: string) =>
    formatApiErrorMessage(error, {
      fallback,
      translateCode: (code) => translate(apiErrorMessageKey(code)),
    });
}
