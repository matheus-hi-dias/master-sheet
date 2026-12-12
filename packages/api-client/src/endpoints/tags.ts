import type { ListTagsQuery, Tag } from '@master-sheet/contracts';
import type { RequestFn } from '../http';

export type ListTagsParams = ListTagsQuery;

export interface TagsEndpoints {
  list(params: ListTagsParams): Promise<Tag[]>;
}

export function createTagsEndpoints(request: RequestFn): TagsEndpoints {
  return {
    list(params) {
      return request<Tag[]>('/tags', {
        method: 'GET',
        query: {
          scope: params.scope,
          search: params.search,
        },
      });
    },
  };
}
