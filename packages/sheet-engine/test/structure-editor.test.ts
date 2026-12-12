import assert from 'node:assert/strict';
import test from 'node:test';
import type { TemplateStructure } from '@master-sheet/contracts';
import {
  addField,
  addSection,
  addTab,
  buildFieldIndex,
  collectAllIds,
  createField,
  createSection,
  createTab,
  dependencyCandidates,
  fieldLabelMap,
  isAutoId,
  moveField,
  moveSection,
  moveTab,
  parseTemplateStructure,
  patchSection,
  removeField,
  removeSection,
  removeTab,
  renameTab,
  reorderFields,
  reorderSections,
  reorderTabs,
  replaceField,
  rewireFieldId,
  slugify,
  uniqueId,
  validateStructure,
} from '../src/structure-editor';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function emptyStructure(): TemplateStructure {
  return { system: 'dnd5e', version: 1, tabs: [] };
}

function singleTabStructure(): TemplateStructure {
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
                type: 'number',
                id: 'dex',
                label: 'Dexterity',
                defaultValue: 10,
              },
              {
                type: 'formula',
                id: 'initiative',
                label: 'Initiative',
                expression: '(str + dex) / 2',
                dependencies: ['str', 'dex'],
              },
            ],
          },
        ],
      },
    ],
  };
}

function nestedRepeaterStructure(): TemplateStructure {
  return {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't_1',
        label: 'Combat',
        sections: [
          {
            id: 's_1',
            title: 'Attacks',
            columns: 1,
            fields: [
              {
                type: 'repeater',
                id: 'attacks',
                label: 'Attacks',
                itemSchema: [
                  {
                    type: 'number',
                    id: 'bonus',
                    label: 'Bonus',
                    defaultValue: 0,
                  },
                  {
                    type: 'formula',
                    id: 'total',
                    label: 'Total',
                    expression: 'bonus + 1',
                    dependencies: ['bonus'],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

function formulaChainStructure(): TemplateStructure {
  return {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't_1',
        label: 'Main',
        sections: [
          {
            id: 's_1',
            title: 'Stats',
            columns: 2,
            fields: [
              { type: 'number', id: 'base', label: 'Base', defaultValue: 10 },
              { type: 'number', id: 'bonus', label: 'Bonus', defaultValue: 2 },
              {
                type: 'formula',
                id: 'total',
                label: 'Total',
                expression: 'base + bonus',
                dependencies: ['base', 'bonus'],
              },
            ],
          },
        ],
      },
    ],
  };
}

function duplicateIdsStructure(): TemplateStructure {
  return {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't_1',
        label: 'Main',
        sections: [
          {
            id: 's_1',
            title: 'Stats',
            columns: 1,
            fields: [
              {
                type: 'number',
                id: 'str',
                label: 'Strength',
                defaultValue: 10,
              },
              {
                type: 'number',
                id: 'str',
                label: 'Duplicate',
                defaultValue: 5,
              },
            ],
          },
        ],
      },
    ],
  };
}

function danglingReferenceStructure(): TemplateStructure {
  return {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't_1',
        label: 'Main',
        sections: [
          {
            id: 's_1',
            title: 'Stats',
            columns: 1,
            fields: [
              {
                type: 'formula',
                id: 'derived',
                label: 'Derived',
                expression: 'nonexistent + 1',
                dependencies: ['nonexistent'],
              },
            ],
          },
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// slugify
// ---------------------------------------------------------------------------

test('slugify strips accents and lowercases', () => {
  assert.equal(slugify('Força'), 'forca');
  assert.equal(slugify('Força de Vontade'), 'forca_de_vontade');
  assert.equal(slugify('  Hit Points (Max) '), 'hit_points_max');
});

test('slugify prefixes digit-starting slugs', () => {
  assert.equal(slugify('2d6'), 'f_2d6');
});

test('slugify falls back to "field" for unusable labels', () => {
  assert.equal(slugify('@#$'), 'field');
});

test('slugify handles repeated underscores without backtracking and trims after truncation', () => {
  assert.equal(slugify(`${'_'.repeat(10000)}a`), 'a');
  assert.equal(slugify('___foo___bar___'), 'foo_bar');
  assert.equal(slugify(`${'a'.repeat(39)}_tail`), 'a'.repeat(39));
});

// ---------------------------------------------------------------------------
// uniqueId
// ---------------------------------------------------------------------------

test('uniqueId returns base when not taken', () => {
  assert.equal(uniqueId('str', ['dex']), 'str');
});

test('uniqueId appends numeric suffix when taken', () => {
  assert.equal(uniqueId('str', ['str']), 'str_2');
  assert.equal(uniqueId('str', ['str', 'str_2']), 'str_3');
});

// ---------------------------------------------------------------------------
// isAutoId
// ---------------------------------------------------------------------------

test('isAutoId detects auto-derived ids including deduplicated variants', () => {
  assert.equal(isAutoId('forca', 'Força'), true);
  assert.equal(isAutoId('forca_2', 'Força'), true);
  assert.equal(isAutoId('f_x7k9qm', 'Força'), false);
});

// ---------------------------------------------------------------------------
// createField
// ---------------------------------------------------------------------------

test('createField produces an English-labeled field', () => {
  const f = createField('number');
  assert.equal(f.type, 'number');
  assert.equal(f.label, 'Number');
  assert.equal(f.id, 'number');
});

test('createField deduplicates ids against taken set', () => {
  const f = createField('number', ['number', 'number_2']);
  assert.equal(f.id, 'number_3');
});

test('createField builds correct repeater shell', () => {
  const f = createField('repeater');
  assert.equal(f.type, 'repeater');
  if (f.type === 'repeater') {
    assert.deepEqual(f.itemSchema, []);
  }
});

// ---------------------------------------------------------------------------
// createSection / createTab
// ---------------------------------------------------------------------------

test('createSection returns English-titled section with one field slot', () => {
  const s = createSection();
  assert.equal(s.title, 'New section');
  assert.deepEqual(s.fields, []);
});

test('createTab returns English-labeled tab with one default section', () => {
  const t = createTab();
  assert.equal(t.label, 'New tab');
  assert.equal(t.sections.length, 1);
});

// ---------------------------------------------------------------------------
// Tab operations
// ---------------------------------------------------------------------------

test('addTab appends a tab immutably', () => {
  const structure = singleTabStructure();
  const newTab = createTab(collectAllIds(structure));
  const next = addTab(structure, newTab);
  assert.equal(next.tabs.length, 2);
  assert.equal(structure.tabs.length, 1);
});

test('renameTab changes only the target tab label', () => {
  const structure = singleTabStructure();
  const next = renameTab(structure, 't_1', 'Renamed');
  assert.equal(next.tabs[0].label, 'Renamed');
});

test('removeTab removes only the target tab', () => {
  const s: TemplateStructure = {
    ...singleTabStructure(),
    tabs: [
      ...singleTabStructure().tabs,
      { id: 't_2', label: 'Extra', sections: [] },
    ],
  };
  const next = removeTab(s, 't_2');
  assert.equal(next.tabs.length, 1);
  assert.equal(next.tabs[0].id, 't_1');
});

test('moveTab shifts a tab by direction, is a no-op at boundaries', () => {
  const s: TemplateStructure = {
    ...singleTabStructure(),
    tabs: [
      singleTabStructure().tabs[0],
      { id: 't_2', label: 'Second', sections: [] },
    ],
  };
  const moved = moveTab(s, 't_1', 1);
  assert.equal(moved.tabs[0].id, 't_2');
  assert.equal(moved.tabs[1].id, 't_1');
  const noOp = moveTab(s, 't_1', -1);
  assert.equal(noOp.tabs[0].id, 't_1');
});

// ---------------------------------------------------------------------------
// Section operations
// ---------------------------------------------------------------------------

test('addSection appends a section to the target tab', () => {
  const structure = singleTabStructure();
  const section = createSection(collectAllIds(structure));
  const next = addSection(structure, 't_1', section);
  assert.equal(next.tabs[0].sections.length, 2);
});

test('patchSection merges patch into matching section', () => {
  const structure = singleTabStructure();
  const next = patchSection(structure, 't_1', 's_1', { title: 'Patched' });
  assert.equal(next.tabs[0].sections[0].title, 'Patched');
  assert.equal(structure.tabs[0].sections[0].title, 'Attributes');
});

test('removeSection removes only the target section', () => {
  const s = addSection(
    singleTabStructure(),
    't_1',
    createSection(['t_1', 's_1']),
  );
  const secondId = s.tabs[0].sections[1].id;
  const next = removeSection(s, 't_1', secondId);
  assert.equal(next.tabs[0].sections.length, 1);
});

test('moveSection reorders sections within a tab', () => {
  const extra = createSection(['t_1', 's_1']);
  const s = addSection(singleTabStructure(), 't_1', extra);
  const moved = moveSection(s, 't_1', 's_1', 1);
  assert.equal(moved.tabs[0].sections[0].id, extra.id);
  assert.equal(moved.tabs[0].sections[1].id, 's_1');
});

// ---------------------------------------------------------------------------
// Field operations
// ---------------------------------------------------------------------------

test('addField and removeField are immutable', () => {
  const structure = singleTabStructure();
  const field = createField('checkbox');
  const withField = addField(structure, 't_1', 's_1', field);
  assert.equal(withField.tabs[0].sections[0].fields.length, 4);
  assert.equal(structure.tabs[0].sections[0].fields.length, 3);
  const without = removeField(withField, 't_1', 's_1', field.id);
  assert.equal(without.tabs[0].sections[0].fields.length, 3);
});

test('replaceField swaps the matching field', () => {
  const structure = singleTabStructure();
  const updated = {
    type: 'number' as const,
    id: 'str',
    label: 'STR',
    defaultValue: 20,
  };
  const next = replaceField(structure, 't_1', 's_1', 'str', updated);
  assert.equal(next.tabs[0].sections[0].fields[0].label, 'STR');
});

test('moveField shifts a field within a section', () => {
  const structure = singleTabStructure();
  const moved = moveField(structure, 't_1', 's_1', 'str', 1);
  assert.equal(moved.tabs[0].sections[0].fields[0].id, 'dex');
  assert.equal(moved.tabs[0].sections[0].fields[1].id, 'str');
});

// ---------------------------------------------------------------------------
// collectAllIds
// ---------------------------------------------------------------------------

test('collectAllIds includes tab, section, and field ids', () => {
  const structure = singleTabStructure();
  const ids = collectAllIds(structure);
  assert.ok(ids.includes('t_1'));
  assert.ok(ids.includes('s_1'));
  assert.ok(ids.includes('str'));
  assert.ok(ids.includes('dex'));
  assert.ok(ids.includes('initiative'));
});

test('collectAllIds recurses into repeater item schemas', () => {
  const ids = collectAllIds(nestedRepeaterStructure());
  assert.ok(ids.includes('attacks'));
  assert.ok(ids.includes('bonus'));
  assert.ok(ids.includes('total'));
});

// ---------------------------------------------------------------------------
// fieldLabelMap
// ---------------------------------------------------------------------------

test('fieldLabelMap returns id -> label for all fields', () => {
  const map = fieldLabelMap(singleTabStructure());
  assert.equal(map['str'], 'Strength');
  assert.equal(map['dex'], 'Dexterity');
  assert.equal(map['initiative'], 'Initiative');
});

// ---------------------------------------------------------------------------
// rewireFieldId
// ---------------------------------------------------------------------------

test('rewireFieldId rewrites formula expressions and dependencies', () => {
  const rewired = rewireFieldId(singleTabStructure(), 'str', 'strength');
  const fields = rewired.tabs[0].sections[0].fields;
  assert.equal(fields[0].id, 'strength');
  const formula = fields.find((f) => f.type === 'formula');
  assert.ok(formula && formula.type === 'formula');
  if (formula && formula.type === 'formula') {
    assert.equal(formula.expression, '(strength + dex) / 2');
    assert.deepEqual(formula.dependencies, ['strength', 'dex']);
  }
});

test('rewireFieldId rewires ids inside repeater item schemas', () => {
  const rewired = rewireFieldId(
    nestedRepeaterStructure(),
    'bonus',
    'attack_bonus',
  );
  const repeater = rewired.tabs[0].sections[0].fields[0];
  assert.equal(repeater.type, 'repeater');
  if (repeater.type === 'repeater') {
    assert.equal(repeater.itemSchema[0].id, 'attack_bonus');
    const total = repeater.itemSchema[1];
    assert.ok(total.type === 'formula');
    if (total.type === 'formula') {
      assert.equal(total.expression, 'attack_bonus + 1');
      assert.deepEqual(total.dependencies, ['attack_bonus']);
    }
  }
});

test('rewireFieldId is a no-op when oldId equals newId', () => {
  const structure = singleTabStructure();
  const result = rewireFieldId(structure, 'str', 'str');
  assert.strictEqual(result, structure);
});

// ---------------------------------------------------------------------------
// dependencyCandidates
// ---------------------------------------------------------------------------

test('dependencyCandidates returns only numeric top-level fields, excluding the given id', () => {
  const structure = singleTabStructure();
  const candidates = dependencyCandidates(structure, 'initiative');
  const ids = candidates.map((c) => c.id);
  assert.ok(ids.includes('str'));
  assert.ok(ids.includes('dex'));
  assert.ok(!ids.includes('initiative'));
});

test('dependencyCandidates excludes text fields', () => {
  const s = addField(singleTabStructure(), 't_1', 's_1', {
    type: 'text',
    id: 'name',
    label: 'Name',
  });
  const candidates = dependencyCandidates(s);
  assert.ok(!candidates.some((c) => c.id === 'name'));
});

// ---------------------------------------------------------------------------
// validateStructure — returns ValidationIssue[]
// ---------------------------------------------------------------------------

test('validateStructure returns empty array for a well-formed structure', () => {
  assert.deepEqual(validateStructure(singleTabStructure()), []);
});

test('validateStructure returns empty array for formula chain structure', () => {
  assert.deepEqual(validateStructure(formulaChainStructure()), []);
});

test('validateStructure reports duplicate field ids', () => {
  const issues = validateStructure(duplicateIdsStructure());
  assert.equal(issues.length, 1);
  assert.equal(issues[0].code, 'DUPLICATE_FIELD_ID');
});

test('validateStructure reports dangling formula dependencies', () => {
  const issues = validateStructure(danglingReferenceStructure());
  assert.ok(issues.some((i) => i.code === 'FORMULA_MISSING_DEPENDENCY'));
});

test('validateStructure returns empty array for an empty-tabs structure', () => {
  assert.deepEqual(validateStructure(emptyStructure()), []);
});

test('validateStructure reports formula-on-formula dependency', () => {
  const structure = singleTabStructure();
  structure.tabs[0].sections[0].fields.push({
    type: 'formula',
    id: 'other',
    label: 'Other',
    expression: 'str + 1',
    dependencies: ['str'],
  });
  structure.tabs[0].sections[0].fields.push({
    type: 'formula',
    id: 'bad',
    label: 'Bad',
    expression: 'other + 1',
    dependencies: ['other'],
  });
  const issues = validateStructure(structure);
  assert.ok(issues.some((i) => i.code === 'FORMULA_DEPENDENCY_ON_FORMULA'));
});

// ---------------------------------------------------------------------------
// buildFieldIndex
// ---------------------------------------------------------------------------

test('buildFieldIndex maps field ids to their tab and section', () => {
  const structure = singleTabStructure();
  const index = buildFieldIndex(structure);
  assert.equal(index.size, 3);
  const entry = index.get('str');
  assert.ok(entry);
  assert.equal(entry?.tab.id, 't_1');
  assert.equal(entry?.section.id, 's_1');
});

test('buildFieldIndex does not index repeater item schema fields', () => {
  const structure = nestedRepeaterStructure();
  const index = buildFieldIndex(structure);
  assert.ok(index.has('attacks'));
  assert.ok(!index.has('bonus'));
  assert.ok(!index.has('total'));
});

// ---------------------------------------------------------------------------
// Index-based reorder (reorderTabs / reorderSections / reorderFields)
// ---------------------------------------------------------------------------

test('reorderTabs moves tabs between indices and ignores invalid/no-op indices', () => {
  const base = singleTabStructure();
  const multi: TemplateStructure = {
    ...base,
    tabs: [
      base.tabs[0],
      { id: 't_2', label: 'Second', sections: [] },
      { id: 't_3', label: 'Third', sections: [] },
    ],
  };

  const forward = reorderTabs(multi, 0, 2);
  assert.deepEqual(
    forward.tabs.map((t) => t.id),
    ['t_2', 't_3', 't_1'],
  );

  const backward = reorderTabs(forward, 2, 0);
  assert.deepEqual(
    backward.tabs.map((t) => t.id),
    ['t_1', 't_2', 't_3'],
  );

  assert.deepEqual(
    reorderTabs(multi, 1, 1).tabs.map((t) => t.id),
    ['t_1', 't_2', 't_3'],
  );
  assert.deepEqual(
    reorderTabs(multi, -1, 2).tabs.map((t) => t.id),
    ['t_1', 't_2', 't_3'],
  );
});

test('reorderSections and reorderFields reorder within their container immutably', () => {
  const s1 = singleTabStructure();
  const withSections = addSection(
    addSection(s1, 't_1', {
      id: 's_2',
      title: 'Two',
      columns: 1,
      fields: [],
    }),
    't_1',
    { id: 's_3', title: 'Three', columns: 1, fields: [] },
  );

  const reorderedSections = reorderSections(withSections, 't_1', 2, 0);
  assert.deepEqual(
    reorderedSections.tabs[0].sections.map((s) => s.id),
    ['s_3', 's_1', 's_2'],
  );

  const reorderedFields = reorderFields(s1, 't_1', 's_1', 0, 2);
  assert.deepEqual(
    reorderedFields.tabs[0].sections[0].fields.map((f) => f.id),
    ['dex', 'initiative', 'str'],
  );
});

// ---------------------------------------------------------------------------
// parseTemplateStructure
// ---------------------------------------------------------------------------

test('parseTemplateStructure validates JSON syntax, schema, and duplicate field ids', () => {
  const validRaw = JSON.stringify(singleTabStructure());
  const ok = parseTemplateStructure(validRaw);
  assert.equal(ok.ok, true);

  const badJson = parseTemplateStructure('{bad json');
  assert.equal(badJson.ok, false);
  if (!badJson.ok) {
    assert.equal(badJson.issues[0].code, 'INVALID_VALUE');
  }

  const dup = parseTemplateStructure(JSON.stringify(duplicateIdsStructure()));
  assert.equal(dup.ok, false);
  if (!dup.ok) {
    assert.ok(dup.issues.some((i) => i.code === 'DUPLICATE_FIELD_ID'));
  }

  const unknownProp = parseTemplateStructure(
    JSON.stringify({ ...singleTabStructure(), extra: true }),
  );
  assert.equal(unknownProp.ok, false);
});
