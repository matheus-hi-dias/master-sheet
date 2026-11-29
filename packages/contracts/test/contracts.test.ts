import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIELD_TYPE_CODES,
  FIELD_TYPE_MESSAGE_KEYS,
  NUMERIC_FIELD_TYPES,
  SUPPORTED_FIELD_TYPES,
  buildDefaultValues,
  buildItemDefaults,
  collectTabFieldLabels,
  fieldTypeMessageKey,
  issueMessageKey,
  passwordMessageKey,
  tabFieldCount,
  templateStructureSchema,
  toNumber,
  toStringValue,
  totalFields,
  type FieldDefinition,
  type TemplateStructure,
} from '../src/index';

const numberField: FieldDefinition = {
  id: 'str',
  label: 'Strength',
  type: 'number',
  min: 0,
  max: 30,
};

test('parses a minimal template structure', () => {
  const structure: TemplateStructure = {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 'main',
        label: 'Main',
        sections: [{ id: 'core', title: 'Core', fields: [numberField] }],
      },
    ],
  };

  const parsed = templateStructureSchema.parse(structure);

  assert.equal(parsed.tabs[0]?.sections[0]?.fields[0]?.id, 'str');
});

test('rejects unknown properties on fields', () => {
  const result = templateStructureSchema.safeParse({
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 'main',
        label: 'Main',
        sections: [
          {
            id: 'core',
            title: 'Core',
            fields: [
              { id: 'str', label: 'Strength', type: 'number', bogus: true },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(result.success, false);
});

test('parses nested repeater fields recursively', () => {
  const result = templateStructureSchema.safeParse({
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 'main',
        label: 'Main',
        sections: [
          {
            id: 'inventory',
            title: 'Inventory',
            fields: [
              {
                id: 'items',
                label: 'Items',
                type: 'repeater',
                itemSchema: [
                  { id: 'name', label: 'Name', type: 'text' },
                  {
                    id: 'nested',
                    label: 'Nested',
                    type: 'repeater',
                    itemSchema: [
                      { id: 'count', label: 'Count', type: 'number' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(result.success, true);
});

test('rejects unknown field types', () => {
  const result = templateStructureSchema.safeParse({
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 'main',
        label: 'Main',
        sections: [
          {
            id: 'core',
            title: 'Core',
            fields: [{ id: 'x', label: 'X', type: 'mystery' }],
          },
        ],
      },
    ],
  });

  assert.equal(result.success, false);
});

test('rejects non-finite numeric bounds and oversized dependency lists', () => {
  const structureWith = (fields: unknown[]) => ({
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 'main',
        label: 'Main',
        sections: [{ id: 'core', title: 'Core', fields }],
      },
    ],
  });

  const nonFinite = templateStructureSchema.safeParse(
    structureWith([
      { id: 'n', label: 'N', type: 'number', min: Number.POSITIVE_INFINITY },
    ]),
  );
  assert.equal(nonFinite.success, false);

  const tooManyDependencies = templateStructureSchema.safeParse(
    structureWith([
      {
        id: 'f',
        label: 'F',
        type: 'formula',
        expression: '0',
        dependencies: Array.from({ length: 501 }, (_, index) => `d${index}`),
      },
    ]),
  );
  assert.equal(tooManyDependencies.success, false);
});

test('buildDefaultValues applies field defaults and seeds values', () => {
  const fields: FieldDefinition[] = [
    { id: 'str', label: 'Strength', type: 'number', defaultValue: 10 },
    { id: 'name', label: 'Name', type: 'text' },
    { id: 'dots', label: 'Dots', type: 'dots', maxDots: 5 },
    { id: 'flag', label: 'Flag', type: 'checkbox', defaultValue: true },
    {
      id: 'choice',
      label: 'Choice',
      type: 'select',
      options: [
        { label: 'A', value: 'a' },
        { label: 'B', value: 'b' },
      ],
    },
    {
      id: 'total',
      label: 'Total',
      type: 'formula',
      expression: 'str + 1',
      dependencies: ['str'],
    },
  ];

  const values = buildDefaultValues(fields, { str: 14, name: 'Aria' });

  assert.deepEqual(values, {
    str: 14,
    name: 'Aria',
    dots: 0,
    flag: true,
    choice: 'a',
    total: undefined,
  });
});

test('buildDefaultValues creates own properties for prototype-like ids', () => {
  const values = buildDefaultValues([
    { id: '__proto__', label: 'Prototype', type: 'text' },
    { id: 'toString', label: 'String', type: 'text' },
  ]);

  assert.equal(Object.hasOwn(values, '__proto__'), true);
  assert.equal(values['__proto__'], '');
  assert.equal(Object.hasOwn(values, 'toString'), true);
  assert.equal(values['toString'], '');
  assert.equal(Object.getPrototypeOf(values), Object.prototype);
});

test('buildItemDefaults uses the repeater schema', () => {
  const defaults = buildItemDefaults([
    { id: 'name', label: 'Name', type: 'text' },
  ]);

  assert.deepEqual(defaults, { name: '' });
});

test('toNumber matches legacy frontend coercion', () => {
  assert.equal(toNumber(3), 3);
  assert.equal(toNumber('4'), 4);
  assert.equal(toNumber(null), 0);
  assert.equal(toNumber(undefined), 0);
  assert.equal(toNumber('not a number'), 0);
  assert.equal(toNumber(false), 0);
});

test('toStringValue matches legacy frontend coercion', () => {
  assert.equal(toStringValue('Aria'), 'Aria');
  assert.equal(toStringValue(12), '12');
  assert.equal(toStringValue(null), '');
  assert.equal(toStringValue(undefined), '');
  assert.equal(toStringValue(false), 'false');
});

test('FIELD_TYPE_CODES covers SUPPORTED_FIELD_TYPES exhaustively', () => {
  assert.deepEqual(FIELD_TYPE_CODES, [...SUPPORTED_FIELD_TYPES]);
  assert.deepEqual(
    Object.keys(FIELD_TYPE_MESSAGE_KEYS).sort(),
    [...SUPPORTED_FIELD_TYPES].sort(),
  );

  for (const code of SUPPORTED_FIELD_TYPES) {
    assert.equal(FIELD_TYPE_MESSAGE_KEYS[code], fieldTypeMessageKey(code));
  }

  assert.deepEqual(NUMERIC_FIELD_TYPES, ['number', 'dots', 'checkbox']);
});

test('message key builders follow namespace.code convention', () => {
  assert.equal(fieldTypeMessageKey('textarea'), 'fieldType.textarea');
  assert.equal(passwordMessageKey('MIN_LENGTH'), 'password.MIN_LENGTH');
  assert.equal(issueMessageKey('FORMULA_CYCLE'), 'issue.FORMULA_CYCLE');
});

test('totalFields, tabFieldCount, and collectTabFieldLabels summarize TemplateStructure', () => {
  const structure: TemplateStructure = {
    system: 'dnd5e',
    version: 1,
    tabs: [
      {
        id: 't1',
        label: 'Core',
        sections: [
          {
            id: 's1',
            title: 'Stats',
            fields: [
              { id: 'str', label: 'Strength', type: 'number' },
              {
                id: 'mod',
                label: 'Modifier',
                type: 'formula',
                expression: 'floor((str - 10) / 2)',
                dependencies: ['str'],
              },
              { id: 'dex', label: 'Dexterity', type: 'number' },
            ],
          },
          {
            id: 's2',
            title: 'Notes',
            fields: [{ id: 'bio', label: 'Bio', type: 'textarea' }],
          },
        ],
      },
      {
        id: 't2',
        label: 'Gear',
        sections: [
          {
            id: 's3',
            title: 'Bag',
            fields: [
              { id: 'gold', label: 'Gold', type: 'number' },
              { id: 'notes', label: 'Notes', type: 'text' },
            ],
          },
        ],
      },
    ],
  };

  assert.equal(tabFieldCount(structure.tabs[0]!), 4);
  assert.equal(tabFieldCount(structure.tabs[1]!), 2);
  assert.equal(totalFields(structure), 6);
  assert.deepEqual(collectTabFieldLabels(structure), [
    'Strength',
    'Dexterity',
    'Bio',
    'Gold',
  ]);
  assert.deepEqual(collectTabFieldLabels(structure, 2), [
    'Strength',
    'Dexterity',
  ]);
});
