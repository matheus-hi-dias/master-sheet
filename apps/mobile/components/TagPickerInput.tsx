import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import {
  appendNormalizedTag,
  canCommitTagInput,
  canOfferCreateTag,
  commitCommaSeparatedTags,
  normalizeTagName,
  normalizeTags,
  removeLastTag,
  removeNormalizedTag,
  type TagInputProps,
} from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { colors } from '@/lib/colors';
import { useTagSuggestions } from '../hooks/useTagSuggestions';

export function TagPickerInput({
  scope,
  value,
  onChange,
  placeholder = 'Adicionar tag…',
  maxTags = 20,
  allowCreate = true,
}: TagInputProps) {
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
      }
    };
  }, []);

  const normalizedInput = normalizeTagName(input);
  const selected = useMemo(() => normalizeTags(value), [value]);

  const filteredSuggestions = useTagSuggestions(
    scope,
    normalizedInput,
    selected,
    focused || normalizedInput.length > 0,
  );

  const addTag = (raw: string) => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    onChange(appendNormalizedTag(selected, raw, maxTags));
    setInput('');
  };

  const handleChangeText = (next: string) => {
    if (next.includes(',')) {
      const committed = commitCommaSeparatedTags(
        next,
        selected,
        filteredSuggestions,
        allowCreate,
        maxTags,
      );
      if (committed.changed) {
        onChange(committed.nextTags);
      }
      setInput(committed.remainingInput);
      return;
    }
    setInput(next);
  };

  const offerCreate = canOfferCreateTag(
    normalizedInput,
    selected,
    filteredSuggestions,
    allowCreate,
  );

  return (
    <View>
      <View
        className={`flex-row flex-wrap items-center gap-1.5 min-h-[42px] bg-bg-panel border rounded-card px-2.5 py-2 ${
          focused ? 'border-gold' : 'border-border'
        }`}
      >
        {selected.map((tag) => (
          <Tag
            key={tag}
            active
            onPress={() => onChange(removeNormalizedTag(selected, tag))}
            accessibilityLabel={`Remover tag ${tag}`}
          >
            {tag} ×
          </Tag>
        ))}

        <TextInput
          value={input}
          onFocus={() => {
            if (blurTimerRef.current) {
              clearTimeout(blurTimerRef.current);
              blurTimerRef.current = null;
            }
            setFocused(true);
          }}
          onBlur={() => {
            blurTimerRef.current = setTimeout(() => setFocused(false), 150);
          }}
          onChangeText={handleChangeText}
          onSubmitEditing={() => {
            if (canCommitTagInput(input, filteredSuggestions, allowCreate)) {
              addTag(input);
            }
          }}
          onKeyPress={({ nativeEvent }) => {
            if (
              nativeEvent.key === 'Backspace' &&
              !input &&
              selected.length > 0
            ) {
              onChange(removeLastTag(selected));
            }
          }}
          placeholder={selected.length === 0 ? placeholder : ''}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          returnKeyType="done"
          maxLength={32}
          className="flex-1 min-w-[100px] py-0.5 text-sm text-text-main font-body"
        />
      </View>

      {focused && (filteredSuggestions.length > 0 || offerCreate) && (
        <View className="mt-1.5 p-2.5 rounded-card border border-border bg-bg-card flex-row flex-wrap gap-1.5">
          {filteredSuggestions.map((suggestion) => (
            <Tag key={suggestion.id} onPress={() => addTag(suggestion.name)}>
              {suggestion.name}
            </Tag>
          ))}
          {offerCreate && (
            <Tag active onPress={() => addTag(normalizedInput)}>
              {`+ Criar "${normalizedInput}"`}
            </Tag>
          )}
        </View>
      )}
    </View>
  );
}
