import { Dices } from 'lucide-react';
import { cn } from '../../../lib/utils';
import {
  NUMERIC_FIELD_TYPES,
  type FieldDefinition,
} from '@master-sheet/contracts';
import type { SheetForm } from '../types/sheet.types';
import { Controller } from 'react-hook-form';
import { DotTracker } from '@master-sheet/ui/dot-tracker';
import { FormulaField } from './FormulaField';
import { RepeaterField } from './RepeaterField';

interface FieldInputProps {
  field: FieldDefinition;
  form: SheetForm;
  error?: string;
  onQuickRoll?: (fieldId: string) => void;
}

const inputClass =
  'w-full bg-bg-panel border border-border rounded-card py-[10px] px-3 text-text-main font-body text-[13px] outline-none transition-all duration-200 placeholder:text-text-muted focus:border-gold focus:shadow-[0_0_0_3px_rgba(212,175,55,0.12)]';

function renderInput(field: FieldDefinition, form: SheetForm) {
  const { register, setValue, getValues } = form;

  switch (field.type) {
    case 'number':
      return (
        <input
          key={field.id}
          type="number"
          min={field.min}
          max={field.max}
          step={field.step}
          {...register(field.id)}
          className={inputClass}
        />
      );
    case 'text':
      return (
        <input
          key={field.id}
          type="text"
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          {...register(field.id)}
          className={inputClass}
        />
      );
    case 'textarea':
      return (
        <textarea
          key={field.id}
          rows={3}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          {...register(field.id)}
          className={cn(inputClass, 'resize-y')}
        />
      );
    case 'dots':
      return (
        <Controller
          key={field.id}
          control={form.control}
          name={field.id}
          render={({ field: controlled }) => (
            <DotTracker
              value={Number(controlled.value) || 0}
              maxDots={field.maxDots ?? 5}
              onChange={controlled.onChange}
            />
          )}
        />
      );
    case 'select':
      return (
        <select
          key={field.id}
          {...register(field.id)}
          className={cn(inputClass, 'cursor-pointer')}
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case 'checkbox': {
      const defaultValue = Boolean(getValues(field.id));
      return (
        <input
          key={field.id}
          type="checkbox"
          defaultChecked={defaultValue}
          {...register(field.id)}
          className="w-4 h-4 accent-[var(--color-gold)] cursor-pointer mt-2"
        />
      );
    }
    case 'formula':
      return (
        <FormulaField
          key={field.id}
          field={field}
          control={form.control}
          setValue={setValue}
        />
      );
    case 'repeater':
      return (
        <Controller
          key={field.id}
          control={form.control}
          name={field.id}
          render={({ field: controlled }) => (
            <RepeaterField
              field={field}
              items={
                Array.isArray(controlled.value)
                  ? (controlled.value as Record<string, unknown>[])
                  : []
              }
              onChange={controlled.onChange}
            />
          )}
        />
      );
  }
}

export function FieldInput({
  field,
  form,
  error,
  onQuickRoll,
}: FieldInputProps) {
  const rhfError = form.formState.errors[field.id]?.message;
  const resolvedError =
    error ?? (typeof rhfError === 'string' ? rhfError : undefined);
  const isRollable =
    onQuickRoll !== undefined &&
    (field.type === 'formula' || NUMERIC_FIELD_TYPES.includes(field.type));

  const usesLabelWrapper =
    field.type !== 'dots' &&
    field.type !== 'repeater' &&
    field.type !== 'formula';
  const labelId = `field-label-${field.id}`;

  const labelContent = (
    <>
      <span
        id={usesLabelWrapper ? undefined : labelId}
        className={cn(
          'block text-[11px] font-bold uppercase tracking-widest text-text-muted mb-1',
          isRollable && 'pr-6',
        )}
      >
        {field.label}
      </span>
      {renderInput(field, form)}
      {resolvedError && (
        <span role="alert" className="block text-xs text-danger mt-1">
          {resolvedError}
        </span>
      )}
    </>
  );

  return (
    <div className="relative min-w-0">
      {usesLabelWrapper ? (
        <label className="block min-w-0">{labelContent}</label>
      ) : (
        <div className="block min-w-0" role="group" aria-labelledby={labelId}>
          {labelContent}
        </div>
      )}
      {isRollable && (
        <button
          type="button"
          aria-label={`Rolar atributo (${field.id})`}
          onClick={() => onQuickRoll(field.id)}
          className="absolute top-0 right-0 text-text-muted hover:text-gold transition-colors cursor-pointer"
        >
          <Dices size={13} />
        </button>
      )}
    </div>
  );
}
