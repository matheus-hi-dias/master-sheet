import { useCallback, useState } from 'react';
import type { TagFilterMode } from '@master-sheet/contracts';

export function useTagFilterState(onChange?: () => void) {
  const [selectedTags, setSelectedTagsState] = useState<string[]>([]);
  const [tagMode, setTagModeState] = useState<TagFilterMode>('or');

  const setSelectedTags = useCallback(
    (next: string[]) => {
      setSelectedTagsState(next);
      onChange?.();
    },
    [onChange],
  );

  const setTagMode = useCallback(
    (next: TagFilterMode) => {
      setTagModeState(next);
      onChange?.();
    },
    [onChange],
  );

  const toggleTag = useCallback(
    (name: string) => {
      setSelectedTagsState((prev) =>
        prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name],
      );
      onChange?.();
    },
    [onChange],
  );

  const clearTags = useCallback(() => {
    setSelectedTagsState([]);
    onChange?.();
  }, [onChange]);

  return {
    selectedTags,
    tagMode,
    setSelectedTags,
    setTagMode,
    toggleTag,
    clearTags,
  };
}
