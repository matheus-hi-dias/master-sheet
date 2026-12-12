import { replaceIdentifier } from './formula';
import { validateTemplateStructure } from './validation';
import {
  NUMERIC_FIELD_TYPES,
  collectFields,
  collectFieldsFromList,
  collectTopLevelFields,
  issue,
  type FieldDefinition,
  type FieldType,
  type SectionDefinition,
  type TabDefinition,
  type TemplateStructure,
  type ValidationIssue,
} from '@master-sheet/contracts';

export interface DepCandidate {
  id: string;
  label: string;
}

const FIELD_DEFAULT_LABELS: Record<FieldType, string> = {
  number: 'Number',
  text: 'Text',
  textarea: 'Text area',
  dots: 'Dots',
  select: 'Select',
  checkbox: 'Checkbox',
  formula: 'Formula',
  repeater: 'Repeater',
};

function trimUnderscores(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) === 95) {
    start += 1;
  }
  while (end > start && value.charCodeAt(end - 1) === 95) {
    end -= 1;
  }
  return value.slice(start, end);
}

export function slugify(value: string): string {
  const stripped = trimUnderscores(
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_'),
  );

  if (!stripped) return 'field';

  const prefixed = /^[a-z]/.test(stripped) ? stripped : `f_${stripped}`;
  return trimUnderscores(prefixed.slice(0, 40));
}

export function uniqueId(base: string, taken: Iterable<string>): string {
  const set = taken instanceof Set ? taken : new Set(taken);
  if (!set.has(base)) return base;

  let suffix = 2;
  while (set.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

export function isAutoId(id: string, label: string): boolean {
  const base = slugify(label);
  if (id === base) return true;

  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}_\\d+$`).test(id);
}

export function createField(
  type: FieldType,
  taken: Iterable<string> = [],
): FieldDefinition {
  const label = FIELD_DEFAULT_LABELS[type];
  const id = uniqueId(slugify(label), taken);

  switch (type) {
    case 'number':
      return { type, id, label, defaultValue: 0 };
    case 'text':
      return { type, id, label };
    case 'textarea':
      return { type, id, label };
    case 'dots':
      return { type, id, label, maxDots: 5, defaultValue: 0 };
    case 'select':
      return {
        type,
        id,
        label,
        options: [
          { label: 'Option A', value: 'a' },
          { label: 'Option B', value: 'b' },
        ],
      };
    case 'checkbox':
      return { type, id, label, defaultValue: false };
    case 'formula':
      return { type, id, label, expression: '0', dependencies: [] };
    case 'repeater':
      return { type, id, label, itemSchema: [] };
  }
}

export function createSection(taken: Iterable<string> = []): SectionDefinition {
  return {
    id: uniqueId(slugify('New section'), taken),
    title: 'New section',
    columns: 1,
    fields: [],
  };
}

export function createTab(taken: Iterable<string> = []): TabDefinition {
  const takenSet = new Set(taken);
  const id = uniqueId(slugify('New tab'), takenSet);
  return {
    id,
    label: 'New tab',
    sections: [createSection([...takenSet, id])],
  };
}

function updateTabs(
  structure: TemplateStructure,
  updater: (tabs: TabDefinition[]) => TabDefinition[],
): TemplateStructure {
  return { ...structure, tabs: updater(structure.tabs) };
}

function moveItemById<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) {
    return items;
  }
  const clone = [...items];
  const [moved] = clone.splice(index, 1);
  clone.splice(target, 0, moved);
  return clone;
}

export function reorderArray<T>(
  items: T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const clone = [...items];
  const [moved] = clone.splice(fromIndex, 1);
  clone.splice(toIndex, 0, moved);
  return clone;
}

function updateTab(
  structure: TemplateStructure,
  tabId: string,
  updater: (tab: TabDefinition) => TabDefinition,
): TemplateStructure {
  return updateTabs(structure, (tabs) =>
    tabs.map((tab) => (tab.id === tabId ? updater(tab) : tab)),
  );
}

function updateSection(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  updater: (section: SectionDefinition) => SectionDefinition,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({
    ...tab,
    sections: tab.sections.map((section) =>
      section.id === sectionId ? updater(section) : section,
    ),
  }));
}

export function addTab(
  structure: TemplateStructure,
  tab: TabDefinition,
): TemplateStructure {
  return updateTabs(structure, (tabs) => [...tabs, tab]);
}

export function renameTab(
  structure: TemplateStructure,
  tabId: string,
  label: string,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({ ...tab, label }));
}

export function removeTab(
  structure: TemplateStructure,
  tabId: string,
): TemplateStructure {
  return updateTabs(structure, (tabs) =>
    tabs.filter((tab) => tab.id !== tabId),
  );
}

export function moveTab(
  structure: TemplateStructure,
  tabId: string,
  direction: -1 | 1,
): TemplateStructure {
  return updateTabs(structure, (tabs) => moveItemById(tabs, tabId, direction));
}

export function reorderTabs(
  structure: TemplateStructure,
  fromIndex: number,
  toIndex: number,
): TemplateStructure {
  return updateTabs(structure, (tabs) =>
    reorderArray(tabs, fromIndex, toIndex),
  );
}

export function addSection(
  structure: TemplateStructure,
  tabId: string,
  section: SectionDefinition,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({
    ...tab,
    sections: [...tab.sections, section],
  }));
}

export function patchSection(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  patch: Partial<SectionDefinition>,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    ...patch,
  }));
}

export function removeSection(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({
    ...tab,
    sections: tab.sections.filter((section) => section.id !== sectionId),
  }));
}

export function moveSection(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  direction: -1 | 1,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({
    ...tab,
    sections: moveItemById(tab.sections, sectionId, direction),
  }));
}

export function reorderSections(
  structure: TemplateStructure,
  tabId: string,
  fromIndex: number,
  toIndex: number,
): TemplateStructure {
  return updateTab(structure, tabId, (tab) => ({
    ...tab,
    sections: reorderArray(tab.sections, fromIndex, toIndex),
  }));
}

export function addField(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  field: FieldDefinition,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    fields: [...section.fields, field],
  }));
}

export function replaceField(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  fieldId: string,
  field: FieldDefinition,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    fields: section.fields.map((candidate) =>
      candidate.id === fieldId ? field : candidate,
    ),
  }));
}

export function removeField(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  fieldId: string,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    fields: section.fields.filter((field) => field.id !== fieldId),
  }));
}

export function moveField(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  fieldId: string,
  direction: -1 | 1,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    fields: moveItemById(section.fields, fieldId, direction),
  }));
}

export function reorderFields(
  structure: TemplateStructure,
  tabId: string,
  sectionId: string,
  fromIndex: number,
  toIndex: number,
): TemplateStructure {
  return updateSection(structure, tabId, sectionId, (section) => ({
    ...section,
    fields: reorderArray(section.fields, fromIndex, toIndex),
  }));
}

export function collectAllIds(structure: TemplateStructure): string[] {
  const ids: string[] = [];

  for (const tab of structure.tabs) {
    ids.push(tab.id);
    for (const section of tab.sections) {
      ids.push(section.id);
      for (const field of collectFieldsFromList(section.fields)) {
        ids.push(field.id);
      }
    }
  }

  return ids;
}

export function fieldLabelMap(
  structure: TemplateStructure,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const field of collectFields(structure)) {
    map[field.id] = field.label;
  }
  return map;
}

function rewireField(
  field: FieldDefinition,
  oldId: string,
  newId: string,
): FieldDefinition {
  const id = field.id === oldId ? newId : field.id;

  if (field.type === 'formula') {
    const dependencies = Array.from(
      new Set(field.dependencies.map((dep) => (dep === oldId ? newId : dep))),
    );
    return {
      ...field,
      id,
      dependencies,
      expression: replaceIdentifier(field.expression, oldId, newId),
    };
  }

  if (field.type === 'repeater') {
    return {
      ...field,
      id,
      itemSchema: (field.itemSchema ?? []).map((child) =>
        rewireField(child, oldId, newId),
      ),
    };
  }

  return { ...field, id };
}

export function rewireFieldId(
  structure: TemplateStructure,
  oldId: string,
  newId: string,
): TemplateStructure {
  if (!oldId || oldId === newId) return structure;

  return updateTabs(structure, (tabs) =>
    tabs.map((tab) => ({
      ...tab,
      sections: tab.sections.map((section) => ({
        ...section,
        fields: section.fields.map((field) => rewireField(field, oldId, newId)),
      })),
    })),
  );
}

export function dependencyCandidates(
  structure: TemplateStructure,
  excludeId?: string,
): DepCandidate[] {
  return collectTopLevelFields(structure)
    .filter(
      (field) =>
        field.id !== excludeId && NUMERIC_FIELD_TYPES.includes(field.type),
    )
    .map((field) => ({ id: field.id, label: field.label }));
}

/**
 * Returns structured validation issues for the given structure.
 * Callers are responsible for mapping issue codes to locale-specific messages
 * via `issueMessageKey` from `@master-sheet/contracts`.
 */
export function validateStructure(
  structure: TemplateStructure,
): ValidationIssue[] {
  const result = validateTemplateStructure(structure);
  return result.ok ? [] : result.issues;
}

/**
 * Builds a lookup map from field id to its containing tab and section.
 * Covers only top-level section fields (not repeater item schemas).
 */
export function buildFieldIndex(
  structure: TemplateStructure,
): Map<string, { tab: TabDefinition; section: SectionDefinition }> {
  const index = new Map<
    string,
    { tab: TabDefinition; section: SectionDefinition }
  >();
  for (const tab of structure.tabs) {
    for (const section of tab.sections) {
      for (const field of section.fields) {
        index.set(field.id, { tab, section });
      }
    }
  }
  return index;
}

export type TemplateStructureParseResult =
  | { ok: true; value: TemplateStructure }
  | { ok: false; issues: ValidationIssue[] };

/**
 * Parses a raw JSON string into a `TemplateStructure`, delegating all
 * structural validation to the shared engine so Web and Mobile accept
 * exactly what the API accepts.
 */
export function parseTemplateStructure(
  raw: string,
): TemplateStructureParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      issues: [issue('INVALID_VALUE', [], 'Invalid JSON payload')],
    };
  }

  const result = validateTemplateStructure(parsed);
  return result.ok
    ? { ok: true, value: result.data }
    : { ok: false, issues: result.issues };
}
