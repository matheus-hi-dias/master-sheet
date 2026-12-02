import { useCallback, useState } from 'react';
import { useDebounce } from './useDebounce';
import { useTagFilterState } from './useTagFilterState';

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
