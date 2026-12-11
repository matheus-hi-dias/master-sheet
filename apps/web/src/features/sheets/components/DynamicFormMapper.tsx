import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { cn } from '../../../lib/utils';
import type { TemplateStructure } from '@master-sheet/contracts';
import { structureDefaultValues } from '@master-sheet/contracts';
import type { SheetForm, SheetFormValues } from '../types/sheet.types';
import { createSheetResolver } from '../lib/sheetValidation';
import { FieldInput } from './FieldInput';

const GRID_COLUMNS_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
};

interface DynamicFormMapperProps {
  structure: TemplateStructure;
  initialValues?: Record<string, unknown>;
  onChange?: (values: SheetFormValues) => void;
  fieldErrors?: Record<string, string>;
  onQuickRoll?: (fieldId: string) => void;
}

export function DynamicFormMapper({
  structure,
  initialValues,
  onChange,
  fieldErrors,
  onQuickRoll,
}: DynamicFormMapperProps) {
  const defaultValues = useMemo(
    () => structureDefaultValues(structure, initialValues),
    // Structure is only expected to change when the component remounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [structure],
  );

  const resolver = useMemo(() => createSheetResolver(structure), [structure]);

  const form = useForm<SheetFormValues>({ defaultValues, resolver });
  const formRef = useRef<SheetForm>(form);
  formRef.current = form;

  const watchedValues = form.watch();

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    onChangeRef.current?.(watchedValues);
  }, [watchedValues]);

  const [activeTabId, setActiveTabId] = useState(structure.tabs[0]?.id);

  const activeTab =
    structure.tabs.find((tab) => tab.id === activeTabId) ?? structure.tabs[0];

  return (
    <div className="flex flex-col gap-4 w-full">
      {structure.tabs.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {structure.tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTabId(tab.id)}
              className={cn(
                'px-4 py-1.5 rounded-full border text-[11px] font-display font-semibold uppercase tracking-[0.12em] transition-all duration-200 cursor-pointer',
                tab.id === activeTab.id
                  ? 'text-gold border-gold bg-gold/10'
                  : 'text-text-muted border-border hover:text-text-main hover:border-gold/40',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {activeTab?.sections.map((section) => {
        const columns = Math.max(
          1,
          Math.min(section.columns ?? 1, section.fields.length),
        );

        return (
          <section key={section.id} className="w-full">
            <h3 className="flex items-center gap-2 mb-3">
              <span className="w-1 h-4 rounded-full bg-gold shrink-0" />
              <span className="text-[12px] font-display font-semibold uppercase tracking-[0.16em] text-gold">
                {section.title}
              </span>
            </h3>

            <div
              className={cn(
                'grid gap-4',
                GRID_COLUMNS_CLASS[columns] ?? GRID_COLUMNS_CLASS[1],
              )}
            >
              {section.fields.map((field) => (
                <FieldInput
                  key={field.id}
                  field={field}
                  form={formRef.current}
                  error={fieldErrors?.[field.id]}
                  onQuickRoll={onQuickRoll}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
