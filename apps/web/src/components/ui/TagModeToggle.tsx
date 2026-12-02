import type { TagFilterMode } from '@master-sheet/contracts';
import { cn } from '../../lib/utils';

interface TagModeToggleProps {
  value: TagFilterMode;
  onChange: (mode: TagFilterMode) => void;
  labels?: { or: string; and: string };
  ariaLabel?: string;
}

const MODE_OPTIONS: TagFilterMode[] = ['or', 'and'];

export function TagModeToggle({
  value,
  onChange,
  labels = { or: 'OR', and: 'AND' },
  ariaLabel = 'Tag match mode',
}: TagModeToggleProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex h-[38px] shrink-0 items-center rounded-card border border-border bg-bg-panel p-1"
    >
      {MODE_OPTIONS.map((mode) => {
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(mode)}
            className={cn(
              'min-w-[40px] px-2.5 h-full rounded text-[11px] font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer',
              active
                ? 'bg-gold text-on-gold'
                : 'text-text-muted hover:text-text-main',
            )}
          >
            {labels[mode]}
          </button>
        );
      })}
    </div>
  );
}
