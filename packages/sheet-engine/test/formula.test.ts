import assert from 'node:assert/strict';
import test from 'node:test';
import corpus from './fixtures/formula-corpus.json';
import {
  collectDependencies,
  collectRollableAttributes,
  computeStructureFormulas,
  evaluateFormula,
  FormulaParseError,
  parseFormula,
  stripFormulaKeys,
  type FormulaValues,
} from '../src/formula';

interface EvaluationCase {
  name: string;
  expression: string;
  values: FormulaValues;
  expected: number | null;
}

interface ParseErrorCase {
  name: string;
  expression: string;
  code: string;
}

interface DependencyCase {
  expression: string;
  expected: string[];
}

test('formula evaluation corpus', () => {
  for (const entry of corpus.evaluation as EvaluationCase[]) {
    assert.equal(
      evaluateFormula(entry.expression, entry.values),
      entry.expected,
      entry.name,
    );
  }
});

test('formula parse error corpus', () => {
  for (const entry of corpus.parseErrors as ParseErrorCase[]) {
    assert.throws(
      () => parseFormula(entry.expression),
      (error: unknown) =>
        error instanceof FormulaParseError && error.code === entry.code,
      entry.name,
    );
  }
});

test('formula dependency corpus', () => {
  for (const entry of corpus.dependencies as DependencyCase[]) {
    assert.deepEqual(
      collectDependencies(entry.expression),
      entry.expected,
      entry.expression,
    );
  }
});

test('evaluateFormula accepts a parsed AST', () => {
  const ast = parseFormula('str + dex');

  assert.equal(evaluateFormula(ast, { str: 2, dex: 3 }), 5);
});

test('evaluateFormula is deterministic across calls', () => {
  const expression = 'floor((str - 10) / 2) + dex';

  assert.equal(evaluateFormula(expression, { str: 15, dex: 2 }), 4);
  assert.equal(evaluateFormula(expression, { str: 15, dex: 2 }), 4);
});

test('stripFormulaKeys and computeStructureFormulas strip static formula keys and evaluate formulas', () => {
  const structure = {
    system: 'dnd5e',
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
              { id: 'str', label: 'Strength', type: 'number' as const },
              {
                id: 'str_mod',
                label: 'STR Mod',
                type: 'formula' as const,
                expression: 'floor((str - 10) / 2)',
                dependencies: ['str'],
              },
            ],
          },
        ],
      },
    ],
  };

  const cleaned = stripFormulaKeys({ str: 16, str_mod: 999 }, structure);
  assert.deepEqual(cleaned, { str: 16 });
  assert.deepEqual(computeStructureFormulas(structure, cleaned), {
    str_mod: 3,
  });
});

test('collectRollableAttributes extracts numeric and evaluated formula attributes cleanly', () => {
  const structure = {
    system: 'dnd5e',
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
              { id: 'name', label: 'Name', type: 'text' as const },
              { id: 'str', label: 'Strength', type: 'number' as const },
              {
                id: 'athletics',
                label: 'Athletics',
                type: 'dots' as const,
                maxDots: 5,
              },
              {
                id: 'str_mod',
                label: 'STR Mod',
                type: 'formula' as const,
                expression: 'floor((str - 10) / 2)',
                dependencies: ['str'],
              },
              {
                id: 'broken_mod',
                label: 'Broken Mod',
                type: 'formula' as const,
                expression: 'str / 0',
                dependencies: ['str'],
              },
            ],
          },
        ],
      },
    ],
  };

  assert.deepEqual(collectRollableAttributes(undefined, { str: 14 }), []);

  assert.deepEqual(
    collectRollableAttributes(structure, {
      name: 'Aragorn',
      str: '16',
      athletics: 3,
    }),
    [
      { id: 'str', label: 'Strength', value: 16 },
      { id: 'athletics', label: 'Athletics', value: 3 },
      { id: 'str_mod', label: 'STR Mod', value: 3 },
    ],
  );

  assert.deepEqual(
    collectRollableAttributes(
      structure,
      { str: 16, athletics: 2 },
      { str_mod: 5, broken_mod: null },
    ),
    [
      { id: 'str', label: 'Strength', value: 16 },
      { id: 'athletics', label: 'Athletics', value: 2 },
      { id: 'str_mod', label: 'STR Mod', value: 5 },
    ],
  );
});

test('parseFormula rejects invalid function arities and accepts valid ones', () => {
  const invalid = [
    'floor()',
    'floor(1, 2)',
    'ceil()',
    'ceil(1, 2)',
    'round()',
    'round(1, 2)',
    'abs()',
    'abs(1, 2)',
    'min()',
    'min(1)',
    'max()',
    'max(1)',
  ];

  for (const expr of invalid) {
    assert.throws(
      () => parseFormula(expr),
      (err) =>
        err instanceof FormulaParseError && err.code === 'FORMULA_SYNTAX',
      `Expected syntax/arity error for "${expr}"`,
    );
  }

  assert.equal(evaluateFormula('floor(1.9)', {}), 1);
  assert.equal(evaluateFormula('min(4, 2, 9)', {}), 2);
  assert.equal(evaluateFormula('max(4, 2, 9)', {}), 9);
});

test('computeStructureFormulas, collectRollableAttributes, and stripFormulaKeys isolate repeaters', () => {
  const structure = {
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
              { id: 'str', label: 'Strength', type: 'number' as const },
              {
                id: 'bonus',
                label: 'Top Bonus',
                type: 'number' as const,
              },
              {
                id: 'attacks',
                label: 'Attacks',
                type: 'repeater' as const,
                itemSchema: [
                  { id: 'hit', label: 'Hit', type: 'number' as const },
                  {
                    id: 'bonus',
                    label: 'Child Formula Bonus',
                    type: 'formula' as const,
                    expression: 'hit * 2',
                    dependencies: ['hit'],
                  },
                ],
              },
              {
                id: 'mod',
                label: 'Modifier',
                type: 'formula' as const,
                expression: 'floor((str - 10) / 2)',
                dependencies: ['str'],
              },
            ],
          },
        ],
      },
    ],
  };

  assert.deepEqual(
    computeStructureFormulas(structure, {
      str: 14,
      bonus: 3,
      attacks: [{ hit: 5, bonus: 99 }],
    }),
    { mod: 2 },
  );

  assert.deepEqual(
    collectRollableAttributes(structure, {
      str: 14,
      bonus: 3,
      attacks: [{ hit: 5, bonus: 99 }],
    }),
    [
      { id: 'str', label: 'Strength', value: 14 },
      { id: 'bonus', label: 'Top Bonus', value: 3 },
      { id: 'mod', label: 'Modifier', value: 2 },
    ],
  );

  assert.deepEqual(
    stripFormulaKeys(
      {
        str: 14,
        bonus: 3,
        mod: 999,
        attacks: [{ hit: 5, bonus: 99 }],
      },
      structure,
    ),
    {
      str: 14,
      bonus: 3,
      attacks: [{ hit: 5 }],
    },
  );
});
