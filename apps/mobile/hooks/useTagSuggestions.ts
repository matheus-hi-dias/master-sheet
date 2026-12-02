import { useQuery } from '@tanstack/react-query';
import { filterTagSuggestions, type TagScope } from '@master-sheet/contracts';
import { apiClient } from '../lib/apiClient';

export function useTagSuggestions(
  scope: TagScope,
  normalizedInput: string,
  selectedTags: readonly string[],
  enabled: boolean,
) {
  const { data: suggestions = [] } = useQuery({
    queryKey: ['tags', scope, normalizedInput],
    enabled,
    queryFn: () =>
      apiClient.tags.list({
        scope,
        search: normalizedInput || undefined,
      }),
  });

  return filterTagSuggestions(suggestions, selectedTags);
}
