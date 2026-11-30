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
