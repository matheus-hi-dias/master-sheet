import { useCallback, useEffect, useState } from 'react';
import { useDebounce } from './useDebounce';
import { useTagFilterState } from './useTagFilterState';

export function usePageClamp(
  totalPages: number | undefined,
  page: number,
  setPage: (page: number) => void,
): void {
  useEffect(() => {
    if (totalPages === undefined) return;
    if (totalPages === 0 && page > 1) {
      setPage(1);
    } else if (totalPages > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [totalPages, page, setPage]);
}

export function useListFilters(delay = 350) {
  const [search, setSearchState] = useState('');
  const [page, setPage] = useState(1);

  const resetPage = useCallback(() => setPage(1), []);
  const setSearch = useCallback((next: string) => {
    setSearchState(next);
    setPage(1);
  }, []);

  const debouncedSearch = useDebounce(search, delay);
  const tagFilter = useTagFilterState(resetPage);

  return {
    search,
    setSearch,
    debouncedSearch,
    page,
    setPage,
    resetPage,
    tagFilter,
  };
}
