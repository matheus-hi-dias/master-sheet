import type { TagScope } from '@master-sheet/contracts';
import type { useTagFilterState } from '../../hooks/useTagFilterState';
import { TagAutocomplete } from './TagAutocomplete';
import { TagModeToggle } from './TagModeToggle';

type FilterLocale = 'en' | 'pt';

const LOCALE_COPY: Record<
  FilterLocale,
  {
    placeholder: string;
    modeLabels: { or: string; and: string };
    modeAriaLabel: string;
  }
> = {
  en: {
    placeholder: 'Filter by tags…',
    modeLabels: { or: 'OR', and: 'AND' },
    modeAriaLabel: 'Tag filter match mode',
  },
  pt: {
    placeholder: 'Filtrar por tags...',
    modeLabels: { or: 'OU', and: 'E' },
    modeAriaLabel: 'Modo de filtro de tags',
  },
};

interface TagFilterControlsProps {
  scope: TagScope;
  filter: ReturnType<typeof useTagFilterState>;
  locale?: FilterLocale;
}

export function TagFilterControls({
  scope,
  filter,
  locale = 'en',
}: TagFilterControlsProps) {
  const copy = LOCALE_COPY[locale];

  return (
    <div className="flex items-center gap-2 w-full md:w-96">
      <div className="flex-1 min-w-0">
        <TagAutocomplete
          scope={scope}
          allowCreate={false}
          value={filter.selectedTags}
          onChange={filter.setSelectedTags}
          placeholder={copy.placeholder}
        />
      </div>
      <TagModeToggle
        value={filter.tagMode}
        onChange={filter.setTagMode}
        labels={copy.modeLabels}
        ariaLabel={copy.modeAriaLabel}
      />
    </div>
  );
}
