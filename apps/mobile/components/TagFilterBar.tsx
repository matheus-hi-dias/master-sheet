import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { TagFilterMode } from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import type { useTagFilter } from '../hooks/useTagFilter';

interface TagFilterBarProps {
  filter: ReturnType<typeof useTagFilter>;
}

const MODE_OPTIONS: { key: TagFilterMode; label: string }[] = [
  { key: 'or', label: 'OU' },
  { key: 'and', label: 'E' },
];

export function TagFilterBar({ filter }: TagFilterBarProps) {
  const { availableTags, selectedTags, tagMode, toggleTag, setTagMode } =
    filter;

  if (availableTags.length === 0 && selectedTags.length === 0) {
    return null;
  }

  const availableNames = new Set(availableTags.map((t) => t.name));
  const displayTags = [
    ...selectedTags
      .filter((name) => !availableNames.has(name))
      .map((name) => ({ id: `selected:${name}`, name })),
    ...availableTags,
  ];

  return (
    <View className="mt-2.5 flex-row items-center gap-2">
      <View className="flex-row bg-bg-card border border-border rounded-card p-0.5">
        {MODE_OPTIONS.map((option) => {
          const active = tagMode === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTagMode(option.key)}
              hitSlop={6}
              className={`px-2.5 py-1.5 rounded-lg ${active ? 'bg-gold' : ''}`}
            >
              <Text
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  active ? 'text-on-gold' : 'text-text-muted'
                }`}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        className="flex-1"
        horizontal
        data={displayTags}
        keyExtractor={(tag) => tag.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
        renderItem={({ item: tag }) => (
          <Tag
            active={selectedTags.includes(tag.name)}
            onPress={() => toggleTag(tag.name)}
          >
            {tag.name}
          </Tag>
        )}
      />
    </View>
  );
}
