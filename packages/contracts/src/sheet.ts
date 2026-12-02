import { z } from 'zod';

export const tagSchema = z.strictObject({
  id: z.string().uuid(),
  name: z.string().min(1).max(32),
});

export type Tag = z.infer<typeof tagSchema>;

export const tagNameSchema = z.string().min(1).max(32);

export const tagScopeSchema = z.enum(['template', 'sheet']);

export type TagScope = z.infer<typeof tagScopeSchema>;

export const tagFilterModeSchema = z.enum(['and', 'or']);

export type TagFilterMode = z.infer<typeof tagFilterModeSchema>;

export function normalizeTagName(raw: string): string {
  return raw.toLowerCase().trim();
}

export function normalizeTags(tags: readonly string[] = []): string[] {
  return Array.from(new Set(tags.map(normalizeTagName).filter(Boolean)));
}

export function appendNormalizedTag(
  tags: readonly string[],
  raw: string,
  maxTags = 20,
): string[] {
  return normalizeTags([...tags, raw]).slice(0, maxTags);
}

export function removeNormalizedTag(
  tags: readonly string[],
  target: string,
): string[] {
  const normalized = normalizeTagName(target);
  return tags.filter((item) => normalizeTagName(item) !== normalized);
}

export interface TagInputProps {
  scope: TagScope;
  value: string[];
  onChange: (nextTags: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  allowCreate?: boolean;
}

export function filterTagSuggestions(
  suggestions: readonly Tag[],
  selected: readonly string[],
): Tag[] {
  return suggestions.filter((item) => !selected.includes(item.name));
}

export function canCommitTagInput(
  raw: string,
  suggestions: readonly Tag[],
  allowCreate: boolean,
): boolean {
  const candidate = normalizeTagName(raw);
  if (!candidate) return false;
  return allowCreate || suggestions.some((item) => item.name === candidate);
}

export function canOfferCreateTag(
  normalizedInput: string,
  selected: readonly string[],
  suggestions: readonly Tag[],
  allowCreate: boolean,
): boolean {
  return (
    allowCreate &&
    normalizedInput.length > 0 &&
    !selected.includes(normalizedInput) &&
    !suggestions.some((item) => item.name === normalizedInput)
  );
}

export function removeLastTag(tags: readonly string[]): string[] {
  return tags.slice(0, -1);
}

export function commitCommaSeparatedTags(
  input: string,
  selected: readonly string[],
  suggestions: readonly Tag[],
  allowCreate: boolean,
  maxTags = 20,
): { nextTags: string[]; remainingInput: string; changed: boolean } {
  const parts = input.split(',');
  const remainingInput = parts[parts.length - 1] ?? '';
  let nextTags: string[] = [...selected];
  let changed = false;

  for (const part of parts.slice(0, -1)) {
    const normalized = normalizeTagName(part);
    if (!canCommitTagInput(normalized, suggestions, allowCreate)) {
      continue;
    }
    const updated = appendNormalizedTag(nextTags, normalized, maxTags);
    if (updated.length !== nextTags.length) {
      changed = true;
    }
    nextTags = updated;
  }

  return { nextTags, remainingInput, changed };
}

export const sheetDataSchema = z.record(z.string(), z.unknown());

export type SheetData = z.infer<typeof sheetDataSchema>;

export const sheetComputedSchema = z.record(z.string(), z.number().nullable());

export type SheetComputed = z.infer<typeof sheetComputedSchema>;

export const sheetTemplateInfoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  system: z.string(),
});

export type SheetTemplateInfo = z.infer<typeof sheetTemplateInfoSchema>;

export const sheetSummarySchema = z.object({
  id: z.string().uuid(),
  character: z.string(),
  data: sheetDataSchema,
  userId: z.string().uuid(),
  templateId: z.string().uuid(),
  template: sheetTemplateInfoSchema.optional(),
  tags: z.array(tagSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type SheetSummary = z.infer<typeof sheetSummarySchema>;
