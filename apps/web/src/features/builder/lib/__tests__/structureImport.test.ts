import type { TemplateStructure } from '@master-sheet/contracts';
import { parseTemplateStructure } from '@master-sheet/sheet-engine/structure-editor';
import { validateTemplateStructure } from '@master-sheet/sheet-engine/validation';

function validStructure(): TemplateStructure {
  return {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't_1',
        label: 'Core',
        sections: [
          {
            id: 's_1',
            title: 'Attributes',
            columns: 2,
            fields: [
              {
                type: 'number',
                id: 'str',
                label: 'Strength',
                defaultValue: 10,
              },
              {
                type: 'formula',
                id: 'modifier',
                label: 'Modifier',
                expression: '(str - 10) / 2',
                dependencies: ['str'],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe('parseTemplateStructure (import path)', () => {
  it('accepts a document the API accepts', () => {
    const raw = JSON.stringify(validStructure());
    const result = parseTemplateStructure(raw);
    expect(result.ok).toBe(true);
    // The API validator agrees.
    expect(validateTemplateStructure(validStructure()).ok).toBe(true);
  });

  it('rejects a document the API also rejects (duplicate field ids)', () => {
    const structure = validStructure();
    structure.tabs[0].sections[0].fields.push({
      type: 'number',
      id: 'str',
      label: 'Duplicate',
      defaultValue: 5,
    });

    const raw = JSON.stringify(structure);
    const result = parseTemplateStructure(raw);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((i) => i.code === 'DUPLICATE_FIELD_ID')).toBe(
        true,
      );
    }
    // The API validator rejects the same document.
    expect(validateTemplateStructure(structure).ok).toBe(false);
  });

  it('rejects a document the API also rejects (unknown property)', () => {
    const raw = JSON.stringify({
      ...validStructure(),
      unexpected: true,
    });
    const result = parseTemplateStructure(raw);
    expect(result.ok).toBe(false);
    expect(validateTemplateStructure(JSON.parse(raw)).ok).toBe(false);
  });

  it('rejects invalid JSON', () => {
    const result = parseTemplateStructure('{not json');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(1);
    }
  });

  it('rejects a payload without tabs (the API would too)', () => {
    const raw = '{"system":"dnd5e","version":1}';
    const result = parseTemplateStructure(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.length).toBeGreaterThan(0);
    }
    expect(validateTemplateStructure(JSON.parse(raw)).ok).toBe(false);
  });
});
