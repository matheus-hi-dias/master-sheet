import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import {
  normalizeTagName,
  normalizeTags,
  type TagScope,
} from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { apiClient } from '../../lib/apiClient';

interface TagAutocompleteProps {
  scope: TagScope;
  value: string[];
  onChange: (nextTags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
}

export function TagAutocomplete({
  scope,
  value,
  onChange,
  placeholder = 'Add tag…',
  maxTags = 20,
}: TagAutocompleteProps) {
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);

  const normalizedInput = normalizeTagName(input);
  const selected = useMemo(() => normalizeTags(value), [value]);

  const { data: suggestions = [] } = useQuery({
    queryKey: ['tags', scope, normalizedInput],
    queryFn: () =>
      apiClient.tags.list({
        scope,
        search: normalizedInput || undefined,
      }),
    enabled: focused || normalizedInput.length > 0,
  });

  const filteredSuggestions = suggestions.filter(
    (item) => !selected.includes(item.name),
  );

  const addTag = (raw: string) => {
    const next = normalizeTags([...selected, raw]).slice(0, maxTags);
    onChange(next);
    setInput('');
  };

  const removeTag = (name: string) => {
    onChange(selected.filter((item) => item !== name));
  };

  return (
    <div className="relative w-full">
      <div className="flex flex-wrap items-center gap-1.5 min-h-[38px] w-full bg-bg-panel border border-border rounded-card py-1.5 px-2.5 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20 transition-all duration-200">
        {selected.map((tag) => (
          <Tag
            key={tag}
            active
            onClick={() => removeTag(tag)}
            accessibilityLabel={`Remove ${tag}`}
          >
            <span>{tag}</span>
            <X size={11} className="ml-1 inline" />
          </Tag>
        ))}

        <input
          type="text"
          value={input}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ',') && normalizedInput) {
              e.preventDefault();
              addTag(normalizedInput);
            } else if (e.key === 'Backspace' && !input && selected.length > 0) {
              removeTag(selected[selected.length - 1]);
            }
          }}
          placeholder={selected.length === 0 ? placeholder : ''}
          maxLength={32}
          className="flex-1 min-w-[90px] bg-transparent text-[13px] text-text-main placeholder:text-text-muted outline-none"
        />
      </div>

      {focused && (filteredSuggestions.length > 0 || normalizedInput) && (
        <div className="absolute z-20 left-0 right-0 mt-1 p-2 rounded-card border border-border bg-bg-card shadow-card flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
          {filteredSuggestions.map((suggestion) => (
            <Tag key={suggestion.id} onClick={() => addTag(suggestion.name)}>
              {suggestion.name}
            </Tag>
          ))}
          {normalizedInput &&
            !selected.includes(normalizedInput) &&
            !filteredSuggestions.some((s) => s.name === normalizedInput) && (
              <Tag active onClick={() => addTag(normalizedInput)}>
                <Plus size={11} className="mr-1 inline" />
                {`Create "${normalizedInput}"`}
              </Tag>
            )}
        </div>
      )}
    </div>
  );
}
