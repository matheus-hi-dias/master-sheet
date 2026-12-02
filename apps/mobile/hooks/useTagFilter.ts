import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TagFilterMode, TagScope } from '@master-sheet/contracts';
import { apiClient } from '../lib/apiClient';

export function useTagFilter(scope: TagScope) {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<TagFilterMode>('or');

  const { data: availableTags = [] } = useQuery({
    queryKey: ['tags', scope],
    queryFn: () => apiClient.tags.list({ scope }),
  });

  const toggleTag = (name: string) => {
    setSelectedTags((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name],
    );
  };

  const clearTags = () => {
    setSelectedTags([]);
  };

  return {
    availableTags,
    selectedTags,
    tagMode,
    setTagMode,
    toggleTag,
    clearTags,
    filterParams:
      selectedTags.length > 0 ? { tags: selectedTags, tagMode } : {},
  };
}
