import {
  collectTopLevelFields,
  type FieldDefinition,
  type TemplateStructure,
} from './template';

export function defaultFieldValue(field: FieldDefinition): unknown {
  switch (field.type) {
    case 'number': {
      if (field.defaultValue !== undefined) {
        return field.defaultValue;
      }
      let base = 0;
      if (field.min !== undefined && base < field.min) {
        base = field.min;
      }
      if (field.max !== undefined && base > field.max) {
        base = field.max;
      }
      return base;
    }
    case 'dots':
      return Math.min(Math.max(0, field.defaultValue ?? 0), field.maxDots);
    case 'checkbox':
      return field.defaultValue ?? false;
    case 'text':
    case 'textarea':
      return '';
    case 'select':
      return field.options[0]?.value ?? undefined;
    case 'formula':
      return undefined;
    case 'repeater':
      return [];
  }
}

export function buildDefaultValues(
  fields: FieldDefinition[],
  seed?: Record<string, unknown>,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};

  for (const field of fields) {
    const value =
      seed && Object.hasOwn(seed, field.id)
        ? seed[field.id]
        : defaultFieldValue(field);

    Object.defineProperty(values, field.id, {
      value,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }

  return values;
}

export function buildItemDefaults(
  itemSchema: FieldDefinition[],
): Record<string, unknown> {
  return buildDefaultValues(itemSchema);
}

export function appendRepeaterItem(
  items: readonly Record<string, unknown>[],
  itemSchema: FieldDefinition[],
): Record<string, unknown>[] {
  return [...items, buildItemDefaults(itemSchema)];
}

export function updateRepeaterItem(
  items: readonly Record<string, unknown>[],
  index: number,
  key: string,
  value: unknown,
): Record<string, unknown>[] {
  return items.map((item, i) =>
    i === index ? { ...item, [key]: value } : item,
  );
}

export function removeRepeaterItem(
  items: readonly Record<string, unknown>[],
  index: number,
): Record<string, unknown>[] {
  return items.filter((_, i) => i !== index);
}

export function structureDefaultValues(
  structure: TemplateStructure,
  seed?: Record<string, unknown>,
): Record<string, unknown> {
  return buildDefaultValues(collectTopLevelFields(structure), seed);
}

export function toNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value ?? 0) || 0;
}

export function toStringValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

export type ParsedNumericInput =
  | { kind: 'empty' }
  | { kind: 'incomplete' }
  | { kind: 'valid'; value: number }
  | { kind: 'invalid' };

export function parseNumericInput(raw: string): ParsedNumericInput {
  const trimmed = raw.trim();
  if (trimmed === '') return { kind: 'empty' };
  if (trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return { kind: 'incomplete' };
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed)
    ? { kind: 'valid', value: parsed }
    : { kind: 'invalid' };
}
