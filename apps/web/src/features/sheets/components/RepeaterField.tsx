import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { evaluateFormula } from '@master-sheet/sheet-engine/formula';
import { cn } from '../../../lib/utils';
import type {
  FieldDefinition,
  RepeaterFieldDefinition,
} from '@master-sheet/contracts';
import {
  appendRepeaterItem,
  removeRepeaterItem,
  updateRepeaterItem,
} from '@master-sheet/contracts';
import { DotTracker } from '@master-sheet/ui/dot-tracker';

interface RepeaterFieldProps {
  field: RepeaterFieldDefinition;
  items: Record<string, unknown>[];
  onChange: (items: Record<string, unknown>[]) => void;
}

const inputClass =
  'w-full bg-bg-panel border border-border rounded-card py-[10px] px-3 text-text-main font-body text-[13px] outline-none transition-all duration-200 placeholder:text-text-muted focus:border-gold focus:shadow-[0_0_0_3px_rgba(212,175,55,0.12)]';

function evaluateInItem(
  expression: string,
  dependencies: string[],
  item: Record<string, unknown>,
): number | null {
  try {
    const context: Record<string, number> = {};
    for (const dep of dependencies) {
      const value = item[dep];
      context[dep] =
        typeof value === 'number' ? value : Number(value ?? 0) || 0;
    }
    return evaluateFormula(expression, context);
  } catch {
    return null;
  }
}

function isIncompleteNumberPrefix(trimmed: string): boolean {
  return (
    trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.'
  );
}

function RepeaterNumberInput({
  value,
  min,
  max,
  step,
  onChange,
}: {
  value: unknown;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draftRaw, setDraftRaw] = useState('');
  const propRaw = value === undefined || value === null ? '' : String(value);
  const displayValue = focused ? draftRaw : propRaw;

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={displayValue}
      onFocus={() => {
        setDraftRaw(propRaw);
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setFocused(true);
        setDraftRaw(nextRaw);
        const trimmed = nextRaw.trim();
        if (isIncompleteNumberPrefix(trimmed)) {
          return;
        }
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          onChange(parsed);
        }
      }}
      className={inputClass}
    />
  );
}

function ItemFieldInput({
  field,
  item,
  onChange,
}: {
  field: FieldDefinition;
  item: Record<string, unknown>;
  onChange: (value: unknown) => void;
}) {
  switch (field.type) {
    case 'number':
      return (
        <RepeaterNumberInput
          value={item[field.id]}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={onChange}
        />
      );
    case 'text':
      return (
        <input
          type="text"
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          value={(item[field.id] as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      );
    case 'textarea':
      return (
        <textarea
          rows={2}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          value={(item[field.id] as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, 'resize-y')}
        />
      );
    case 'dots':
      return (
        <DotTracker
          value={(item[field.id] as number | undefined) ?? 0}
          maxDots={field.maxDots ?? 5}
          onChange={onChange}
        />
      );
    case 'select':
      return (
        <select
          value={(item[field.id] as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className={cn(inputClass, 'cursor-pointer')}
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case 'checkbox':
      return (
        <input
          type="checkbox"
          checked={Boolean(item[field.id])}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 accent-[var(--color-gold)] cursor-pointer mt-2"
        />
      );
    case 'formula': {
      const result = evaluateInItem(field.expression, field.dependencies, item);
      return (
        <span className="block py-2 font-display text-[15px] font-bold text-text-main tabular-nums">
          {result === null ? '—' : result}
        </span>
      );
    }
    case 'repeater':
      return null;
  }
}

export function RepeaterField({ field, items, onChange }: RepeaterFieldProps) {
  const updateItem = (index: number, key: string, value: unknown) => {
    onChange(updateRepeaterItem(items, index, key, value));
  };

  const addItem = () => {
    onChange(appendRepeaterItem(items, field.itemSchema));
  };

  const removeItem = (index: number) => {
    onChange(removeRepeaterItem(items, index));
  };

  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div
          key={index}
          className="relative border border-border rounded-card bg-bg-panel/50 p-3"
        >
          <button
            type="button"
            aria-label={`Remove item ${index + 1}`}
            onClick={() => removeItem(index)}
            className="absolute top-2 right-2 p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer"
          >
            <Trash2 size={13} />
          </button>

          <div className="grid gap-2.5 mt-1 pr-8">
            {field.itemSchema.map((itemField) => {
              const labelSpan = (
                <span className="block text-[11px] font-bold uppercase tracking-widest text-text-muted mb-1">
                  {itemField.label}
                </span>
              );
              const control = (
                <ItemFieldInput
                  field={itemField}
                  item={item}
                  onChange={(v) => updateItem(index, itemField.id, v)}
                />
              );

              if (itemField.type === 'dots' || itemField.type === 'formula') {
                return (
                  <div key={itemField.id} className="block">
                    {labelSpan}
                    {control}
                  </div>
                );
              }

              return (
                <label key={itemField.id} className="block">
                  {labelSpan}
                  {control}
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={addItem}
        className="w-full flex items-center justify-center gap-1.5 py-2 border border-dashed border-border rounded-card text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted hover:text-gold hover:border-gold transition-colors cursor-pointer"
      >
        <Plus size={14} /> Add item
      </button>
    </div>
  );
}
