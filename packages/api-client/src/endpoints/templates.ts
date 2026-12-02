import type {
  PaginatedResult,
  TagFilterMode,
  TemplateSummary,
  UpsertTemplatePayload,
} from '@master-sheet/contracts';
import type { RequestFn } from '../http';

export type TemplateScope = 'public' | 'mine';

/**
 * Default ownership scope applied when `templates.list` omits `scope`.
 * Explicitly set to `'public'` so both web and mobile receive consistent browse results.
 */
export const DEFAULT_TEMPLATES_SCOPE: TemplateScope = 'public';
export const DEFAULT_TEMPLATES_PAGE = 1;
export const DEFAULT_TEMPLATES_LIMIT = 12;

export interface ListTemplatesParams {
  tags?: string[];
  tagMode?: TagFilterMode;
  isPublic?: boolean;
  search?: string;
  system?: string;
  /** Ownership filter (`'public' | 'mine'`). Defaults to `'public'` when `isPublic` is also omitted. */
  scope?: TemplateScope;
  /** 1-based page number. Defaults to `1`. */
  page?: number;
  /** Page size (API caps at 100). Defaults to `12`. */
  limit?: number;
}

export interface TemplatesEndpoints {
  /** Lists templates. Defaults `scope` to `'public'` (when `isPublic` is omitted), `page` to `1`, and `limit` to `12`. */
  list(params?: ListTemplatesParams): Promise<PaginatedResult<TemplateSummary>>;
  detail(id: string): Promise<TemplateSummary>;
  create(payload: UpsertTemplatePayload): Promise<TemplateSummary>;
  update(
    id: string,
    payload: Partial<UpsertTemplatePayload>,
  ): Promise<TemplateSummary>;
  fork(id: string): Promise<TemplateSummary>;
  remove(id: string): Promise<void>;
}

export function createTemplatesEndpoints(
  request: RequestFn,
): TemplatesEndpoints {
  return {
    list(params = {}) {
      return request<PaginatedResult<TemplateSummary>>('/templates', {
        method: 'GET',
        query: {
          tags: params.tags,
          tagMode: params.tagMode,
          isPublic: params.isPublic,
          search: params.search,
          system: params.system,
          scope:
            params.scope ??
            (params.isPublic === undefined
              ? DEFAULT_TEMPLATES_SCOPE
              : undefined),
          page: params.page ?? DEFAULT_TEMPLATES_PAGE,
          limit: params.limit ?? DEFAULT_TEMPLATES_LIMIT,
        },
      });
    },
    detail(id) {
      return request<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, {
        method: 'GET',
      });
    },
    create(payload) {
      return request<TemplateSummary>('/templates', {
        method: 'POST',
        body: payload,
      });
    },
    update(id, payload) {
      return request<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      });
    },
    fork(id) {
      return request<TemplateSummary>(
        `/templates/${encodeURIComponent(id)}/fork`,
        {
          method: 'POST',
        },
      );
    },
    remove(id) {
      return request<void>(`/templates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}
