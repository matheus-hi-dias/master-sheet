import assert from 'node:assert/strict';
import test from 'node:test';
import {
  API_ERROR_CODES,
  FIELD_TYPE_CODES,
  FIELD_TYPE_MESSAGE_KEYS,
  ISSUE_CODES,
  MAX_DOTS,
  NUMERIC_FIELD_TYPES,
  PASSWORD_RULE_CODES,
  SUPPORTED_FIELD_TYPES,
  apiErrorMessageKey,
  appendRepeaterItem,
  authRegisterResponseSchema,
  buildDefaultValues,
  buildItemDefaults,
  canCommitTagInput,
  canOfferCreateTag,
  clientPlatformSchema,
  collectFieldsFromList,
  collectTabFieldLabels,
  collectTopLevelFields,
  commitCommaSeparatedTags,
  createSheetPayloadSchema,
  defaultFieldValue,
  fieldTypeMessageKey,
  filterTagSuggestions,
  formatIssuePath,
  isApiErrorCode,
  isIssueCode,
  isPasswordRuleCode,
  issueMessageKey,
  listSheetsQuerySchema,
  listTagsQuerySchema,
  loginPayloadSchema,
  normalizeTagName,
  normalizeTags,
  parseNumericInput,
  passwordMessageKey,
  removeLastTag,
  removeRepeaterItem,
  sheetDetailSchema,
  sheetSummarySchema,
  structureDefaultValues,
  tabFieldCount,
  templateStructureSchema,
  toApiErrorCode,
  toNumber,
  toStringValue,
  updateRepeaterItem,
  updateSheetPayloadSchema,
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

test('appendRepeaterItem, updateRepeaterItem, and removeRepeaterItem mutate immutably', () => {
  const itemSchema: FieldDefinition[] = [
    { id: 'weapon', label: 'Weapon', type: 'text' },
    { id: 'bonus', label: 'Bonus', type: 'number', defaultValue: 1 },
  ];
  const initial: Record<string, unknown>[] = [];

  const appended = appendRepeaterItem(initial, itemSchema);
  assert.deepEqual(appended, [{ weapon: '', bonus: 1 }]);
  assert.deepEqual(initial, []);

  const updated = updateRepeaterItem(appended, 0, 'weapon', 'Longsword');
  assert.deepEqual(updated, [{ weapon: 'Longsword', bonus: 1 }]);
  assert.deepEqual(appended, [{ weapon: '', bonus: 1 }]);

  const second = appendRepeaterItem(updated, itemSchema);
  const removed = removeRepeaterItem(second, 0);
  assert.deepEqual(removed, [{ weapon: '', bonus: 1 }]);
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

test('API_ERROR_CODES combines disjoint ISSUE_CODES and PASSWORD_RULE_CODES', () => {
  const issueSet = new Set<string>(ISSUE_CODES);
  const passwordSet = new Set<string>(PASSWORD_RULE_CODES);

  for (const code of PASSWORD_RULE_CODES) {
    assert.equal(issueSet.has(code), false);
  }
  for (const code of ISSUE_CODES) {
    assert.equal(passwordSet.has(code), false);
  }

  assert.deepEqual(API_ERROR_CODES, [...ISSUE_CODES, ...PASSWORD_RULE_CODES]);
});

test('type guards, toApiErrorCode, and apiErrorMessageKey resolve wire codes', () => {
  assert.equal(isIssueCode('FORMULA_SYNTAX'), true);
  assert.equal(isIssueCode('MIN_LENGTH'), false);
  assert.equal(isPasswordRuleCode('MIN_LENGTH'), true);
  assert.equal(isPasswordRuleCode('FORMULA_SYNTAX'), false);
  assert.equal(isApiErrorCode('FORMULA_SYNTAX'), true);
  assert.equal(isApiErrorCode('MIN_LENGTH'), true);
  assert.equal(isApiErrorCode('isEmail'), false);

  assert.equal(toApiErrorCode('FORMULA_SYNTAX'), 'FORMULA_SYNTAX');
  assert.equal(toApiErrorCode('LOWERCASE'), 'LOWERCASE');
  assert.equal(toApiErrorCode('isEmail'), 'INVALID_VALUE');
  assert.equal(toApiErrorCode('UNKNOWN_OR_IGNORED'), 'INVALID_VALUE');
  assert.equal(toApiErrorCode(''), 'INVALID_VALUE');

  for (const code of ISSUE_CODES) {
    assert.equal(apiErrorMessageKey(code), `issue.${code}`);
  }
  for (const code of PASSWORD_RULE_CODES) {
    assert.equal(apiErrorMessageKey(code), `password.${code}`);
  }
});

test('formatIssuePath formats string and numeric segments consistently', () => {
  assert.equal(formatIssuePath([]), '');
  assert.equal(formatIssuePath(['email']), 'email');
  assert.equal(
    formatIssuePath(['tabs', 0, 'sections', 1, 'id']),
    'tabs[0].sections[1].id',
  );
  assert.equal(formatIssuePath([0, 'name']), '[0].name');
});

test('collectFieldsFromList traverses nested repeater item schemas', () => {
  const fields: FieldDefinition[] = [
    {
      id: 'items',
      label: 'Items',
      type: 'repeater',
      itemSchema: [
        { id: 'name', label: 'Name', type: 'text' },
        {
          id: 'mods',
          label: 'Mods',
          type: 'repeater',
          itemSchema: [{ id: 'val', label: 'Value', type: 'number' }],
        },
      ],
    },
  ];

  assert.deepEqual(
    collectFieldsFromList(fields).map((f) => f.id),
    ['items', 'name', 'mods', 'val'],
  );
});

test('auth wire schemas parse valid platform and payloads', () => {
  assert.equal(clientPlatformSchema.parse('web'), 'web');
  assert.equal(clientPlatformSchema.parse('mobile'), 'mobile');
  assert.equal(clientPlatformSchema.safeParse('desktop').success, false);

  assert.deepEqual(
    loginPayloadSchema.parse({ email: 'a@b.com', password: 'secret' }),
    { email: 'a@b.com', password: 'secret' },
  );

  const registerResp = authRegisterResponseSchema.parse({
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'a@b.com',
      name: null,
      emailVerified: false,
    },
    email_verification_required: true,
  });
  assert.equal(registerResp.email_verification_required, true);
});

test('sheet wire schemas parse create, update, list query, summary, and detail payloads', () => {
  const templateId = '00000000-0000-4000-8000-000000000010';
  const sheetId = '00000000-0000-4000-8000-000000000020';
  const userId = '00000000-0000-4000-8000-000000000030';

  const createPayload = createSheetPayloadSchema.parse({
    templateId,
    character: 'Aragorn',
    data: { str: 16 },
  });
  assert.equal(createPayload.character, 'Aragorn');
  assert.equal(
    createSheetPayloadSchema.safeParse({ templateId, character: '' }).success,
    false,
  );

  const updatePayload = updateSheetPayloadSchema.parse({
    character: 'Strider',
    data: { hp: 42 },
  });
  assert.equal(updatePayload.character, 'Strider');

  const query = listSheetsQuerySchema.parse({
    search: 'aragorn',
    templateId,
    page: 1,
    limit: 20,
  });
  assert.equal(query.limit, 20);
  assert.equal(listSheetsQuerySchema.safeParse({ limit: 101 }).success, false);

  const summary = sheetSummarySchema.parse({
    id: sheetId,
    character: 'Aragorn',
    data: { str: 16 },
    userId,
    templateId,
    template: { id: templateId, name: 'D&D 5e', system: 'dnd5e' },
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
  });
  assert.equal(summary.template?.name, 'D&D 5e');

  const detail = sheetDetailSchema.parse({
    ...summary,
    computed: { str_mod: 3, broken: null },
    template: {
      id: templateId,
      name: 'D&D 5e',
      system: 'dnd5e',
      version: 1,
      structure: { system: 'dnd5e', version: 1, tabs: [] },
    },
  });
  assert.equal(detail.computed.str_mod, 3);
  assert.equal(detail.computed.broken, null);
});

test('tag normalization and listTagsQuerySchema enforce canonical dual-scope rules', () => {
  assert.equal(normalizeTagName('  D&D 5e '), 'd&d 5e');
  assert.deepEqual(normalizeTags([' D&D ', 'd&d', 'Fantasy  ', '   ']), [
    'd&d',
    'fantasy',
  ]);

  assert.deepEqual(
    listTagsQuerySchema.parse({ scope: 'sheet', search: 'cam' }),
    { scope: 'sheet', search: 'cam' },
  );
  assert.equal(
    listTagsQuerySchema.safeParse({ scope: 'invalid' }).success,
    false,
  );

  const suggestions = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'dnd5e' },
    { id: '00000000-0000-4000-8000-000000000002', name: 'fantasy' },
  ];
  assert.deepEqual(filterTagSuggestions(suggestions, ['dnd5e']), [
    suggestions[1],
  ]);
  assert.equal(canCommitTagInput('fantasy', suggestions, false), true);
  assert.equal(canCommitTagInput('homebrew', suggestions, false), false);
  assert.equal(canCommitTagInput('homebrew', suggestions, true), true);
  assert.equal(
    canOfferCreateTag('homebrew', ['dnd5e'], suggestions, true),
    true,
  );
  assert.equal(canOfferCreateTag('dnd5e', ['dnd5e'], suggestions, true), false);
  assert.equal(
    canOfferCreateTag('fantasy', ['dnd5e'], suggestions, true),
    false,
  );
  assert.deepEqual(removeLastTag(['dnd5e', 'fantasy']), ['dnd5e']);
  assert.deepEqual(
    commitCommaSeparatedTags(
      '  Fantasy , Homebrew, draft',
      ['dnd5e'],
      suggestions,
      true,
    ),
    {
      nextTags: ['dnd5e', 'fantasy', 'homebrew'],
      remainingInput: ' draft',
      changed: true,
    },
  );
});

test('parseNumericInput classifies empty, incomplete, valid, and invalid drafts', () => {
  assert.deepEqual(parseNumericInput(''), { kind: 'empty' });
  assert.deepEqual(parseNumericInput('   '), { kind: 'empty' });
  assert.deepEqual(parseNumericInput('-'), { kind: 'incomplete' });
  assert.deepEqual(parseNumericInput('.'), { kind: 'incomplete' });
  assert.deepEqual(parseNumericInput('-.'), { kind: 'incomplete' });
  assert.deepEqual(parseNumericInput(' - '), { kind: 'incomplete' });
  assert.deepEqual(parseNumericInput('42'), { kind: 'valid', value: 42 });
  assert.deepEqual(parseNumericInput('-3.5'), { kind: 'valid', value: -3.5 });
  assert.deepEqual(parseNumericInput('abc'), { kind: 'invalid' });
  assert.deepEqual(parseNumericInput('Infinity'), { kind: 'invalid' });
});

test('templateStructureSchema enforces MAX_DOTS, non-empty select options, and non-empty repeater itemSchema', () => {
  assert.equal(MAX_DOTS, 100);

  const valid = templateStructureSchema.safeParse({
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 't1',
        label: 'Main',
        sections: [
          {
            id: 's1',
            title: 'Stats',
            fields: [
              {
                id: 'hp_dots',
                label: 'HP Dots',
                type: 'dots',
                maxDots: 100,
                defaultValue: 3,
              },
              {
                id: 'rank',
                label: 'Rank',
                type: 'select',
                options: [{ label: 'Novice', value: 'novice' }],
              },
              {
                id: 'skills',
                label: 'Skills',
                type: 'repeater',
                itemSchema: [{ id: 'name', label: 'Name', type: 'text' }],
              },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(valid.success, true);

  const wrap = (field: Record<string, unknown>) =>
    templateStructureSchema.safeParse({
      system: 'custom',
      version: 1,
      tabs: [
        {
          id: 't1',
          label: 'Main',
          sections: [{ id: 's1', title: 'S1', fields: [field] }],
        },
      ],
    }).success;

  assert.equal(wrap({ id: 'd', label: 'D', type: 'dots', maxDots: 0 }), false);
  assert.equal(
    wrap({ id: 'd', label: 'D', type: 'dots', maxDots: 2.5 }),
    false,
  );
  assert.equal(
    wrap({ id: 'd', label: 'D', type: 'dots', maxDots: 101 }),
    false,
  );
  assert.equal(
    wrap({
      id: 'd',
      label: 'D',
      type: 'dots',
      maxDots: 5,
      defaultValue: 1.5,
    }),
    false,
  );
  assert.equal(
    wrap({
      id: 'd',
      label: 'D',
      type: 'dots',
      maxDots: 5,
      defaultValue: -1,
    }),
    false,
  );
  assert.equal(
    wrap({ id: 's', label: 'S', type: 'select', options: [] }),
    false,
  );
  assert.equal(
    wrap({ id: 'r', label: 'R', type: 'repeater', itemSchema: [] }),
    false,
  );
});

test('defaultFieldValue clamps bounds and collectTopLevelFields excludes repeater children', () => {
  assert.equal(
    defaultFieldValue({ id: 'str', label: 'STR', type: 'number', min: 5 }),
    5,
  );
  assert.equal(
    defaultFieldValue({ id: 'debt', label: 'Debt', type: 'number', max: -2 }),
    -2,
  );
  assert.equal(
    defaultFieldValue({
      id: 'dots',
      label: 'Dots',
      type: 'dots',
      maxDots: 5,
      defaultValue: 9,
    }),
    5,
  );
  assert.equal(
    defaultFieldValue({
      id: 'empty_sel',
      label: 'Empty',
      type: 'select',
      options: [],
    }),
    undefined,
  );

  const structure = {
    system: 'custom',
    version: 1,
    tabs: [
      {
        id: 't1',
        label: 'Main',
        sections: [
          {
            id: 's1',
            title: 'Stats',
            fields: [
              { id: 'str', label: 'STR', type: 'number' as const, min: 3 },
              {
                id: 'weapons',
                label: 'Weapons',
                type: 'repeater' as const,
                itemSchema: [
                  { id: 'bonus', label: 'Bonus', type: 'number' as const },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  assert.deepEqual(
    collectTopLevelFields(structure).map((f) => f.id),
    ['str', 'weapons'],
  );
  assert.deepEqual(structureDefaultValues(structure), {
    str: 3,
    weapons: [],
  });
});
