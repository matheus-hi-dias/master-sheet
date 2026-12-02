import type {
  CreateSheetPayload,
  ListSheetsQuery,
  PaginatedResult,
  SheetDetail,
  SheetSummary,
  UpdateSheetPayload,
} from '@master-sheet/contracts';
import type { RequestFn } from '../http';

export const DEFAULT_SHEETS_PAGE = 1;
export const DEFAULT_SHEETS_LIMIT = 20;

export type ListSheetsParams = ListSheetsQuery;

export interface SheetsEndpoints {
  list(params?: ListSheetsParams): Promise<PaginatedResult<SheetSummary>>;
  detail(id: string): Promise<SheetDetail>;
  create(payload: CreateSheetPayload): Promise<SheetDetail>;
  update(id: string, payload: UpdateSheetPayload): Promise<SheetDetail>;
  remove(id: string): Promise<void>;
}

export function createSheetsEndpoints(request: RequestFn): SheetsEndpoints {
  return {
    list(params = {}) {
      return request<PaginatedResult<SheetSummary>>('/sheets', {
        method: 'GET',
        query: {
          search: params.search,
          templateId: params.templateId,
          tags: params.tags,
          tagMode: params.tagMode,
          page: params.page ?? DEFAULT_SHEETS_PAGE,
          limit: params.limit ?? DEFAULT_SHEETS_LIMIT,
        },
      });
    },
    detail(id) {
      return request<SheetDetail>(`/sheets/${encodeURIComponent(id)}`, {
        method: 'GET',
      });
    },
    create(payload) {
      return request<SheetDetail>('/sheets', {
        method: 'POST',
        body: payload,
      });
    },
    update(id, payload) {
      return request<SheetDetail>(`/sheets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      });
    },
    remove(id) {
      return request<void>(`/sheets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}
