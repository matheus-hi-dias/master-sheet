import type { TabDefinition, TemplateStructure } from './template';

export function tabFieldCount(tab: TabDefinition): number {
  return tab.sections.reduce((sum, section) => sum + section.fields.length, 0);
}

export function totalFields(structure: TemplateStructure): number {
  return structure.tabs.reduce((sum, tab) => sum + tabFieldCount(tab), 0);
}

export function collectTabFieldLabels(
  structure: TemplateStructure,
  limit = 4,
): string[] {
  const labels: string[] = [];

  for (const tab of structure.tabs) {
    for (const section of tab.sections) {
      for (const field of section.fields) {
        if (labels.length >= limit) {
          return labels;
        }

        if (field.type === 'formula') {
          continue;
        }

        labels.push(field.label);
      }
    }
  }

  return labels;
}
