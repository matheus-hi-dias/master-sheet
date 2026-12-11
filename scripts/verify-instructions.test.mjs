import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyInstructionsRoot } from './verify-instructions.mjs';

function writeJson(filePath, value) {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function createFixtureRepo({
  readme,
  agents,
  apiAgents = 'Uses `@master-sheet/contracts`.\n',
  config = 'context: |\n  See `README.md`.\n',
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'master-sheet-instructions-'));

  mkdirSync(join(root, 'packages', 'contracts'), { recursive: true });
  writeJson(join(root, 'packages', 'contracts', 'package.json'), {
    name: '@master-sheet/contracts',
  });

  mkdirSync(join(root, 'packages', 'ui'), { recursive: true });
  writeJson(join(root, 'packages', 'ui', 'package.json'), {
    name: '@master-sheet/ui',
  });

  mkdirSync(join(root, 'packages', 'eslint-config'), { recursive: true });
  writeJson(join(root, 'packages', 'eslint-config', 'package.json'), {
    name: '@master-sheet/eslint-config',
  });

  mkdirSync(join(root, 'apps', 'api'), { recursive: true });
  writeJson(join(root, 'apps', 'api', 'package.json'), {
    name: '@master-sheet/api',
  });

  mkdirSync(join(root, 'openspec'), { recursive: true });

  writeFileSync(
    join(root, 'README.md'),
    readme ??
      [
        '# Repo',
        '',
        '| Workspace | Package | Stack |',
        '| --- | --- | --- |',
        '| `apps/api` | `@master-sheet/api` | NestJS |',
        '| `packages/contracts` | `@master-sheet/contracts` | Zod |',
        '| `packages/ui` | `@master-sheet/ui` | UI |',
        '| `packages/eslint-config` | `@master-sheet/eslint-config` | ESLint |',
        '',
      ].join('\n'),
    'utf8',
  );

  writeFileSync(
    join(root, 'AGENTS.md'),
    agents ??
      [
        '# Agents',
        '',
        '<!-- package-inventory: subset -->',
        '| concern | owner |',
        '| --- | --- |',
        '| schemas | `packages/contracts` |',
        '| primitives | `packages/ui` |',
        '',
      ].join('\n'),
    'utf8',
  );

  writeFileSync(join(root, 'apps', 'api', 'AGENTS.md'), apiAgents, 'utf8');
  writeFileSync(join(root, 'openspec', 'config.yaml'), config, 'utf8');

  return root;
}

test('passes for complete README table, marked subset table, and valid mentions', () => {
  const root = createFixtureRepo({
    config: 'context: |\n  Shared code lives under packages/. See README.md.\n',
  });
  try {
    const result = verifyInstructionsRoot(root);
    assert.deepEqual(result.errors, []);
    assert.equal(result.inventoriesChecked, 2);
    assert.equal(result.readmeHasCompleteInventory, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects inline and single-line mentions of missing packages', () => {
  const root = createFixtureRepo({
    agents: 'Use `packages/ghost` and `@master-sheet/phantom`.\n',
    apiAgents: 'Also see `packages/missing-pkg`.\n',
  });
  try {
    const result = verifyInstructionsRoot(root);
    assert.ok(
      result.errors.some(
        (e) => e.includes('AGENTS.md') && e.includes('packages/ghost'),
      ),
    );
    assert.ok(
      result.errors.some(
        (e) => e.includes('AGENTS.md') && e.includes('@master-sheet/phantom'),
      ),
    );
    assert.ok(
      result.errors.some(
        (e) =>
          e.includes('apps/api/AGENTS.md') &&
          e.includes('packages/missing-pkg'),
      ),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('requires completeness for unmarked tables even when packages appear in column 2', () => {
  const root = createFixtureRepo({
    agents: [
      '| concern | owner |',
      '| --- | --- |',
      '| schemas | `packages/contracts` |',
      '| primitives | `packages/ui` |',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(root);
    assert.ok(
      result.errors.some(
        (e) =>
          e.includes('AGENTS.md') &&
          e.includes('does not mention packages/eslint-config'),
      ),
      `Expected missing package error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('still rejects nonexistent packages inside a subset-marked table', () => {
  const root = createFixtureRepo({
    agents: [
      '<!-- package-inventory: subset -->',
      '| concern | owner |',
      '| --- | --- |',
      '| schemas | `packages/contracts` |',
      '| phantom | `packages/phantom` |',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(root);
    assert.ok(
      result.errors.some(
        (e) => e.includes('AGENTS.md') && e.includes('packages/phantom'),
      ),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails when zero inventories are checked or README lacks a complete inventory', () => {
  const root = createFixtureRepo({
    readme: '# Empty README\n\nNo workspace table here.\n',
    agents: '# Agents\n\nSee README.\n',
  });
  try {
    const result = verifyInstructionsRoot(root);
    assert.equal(result.inventoriesChecked, 0);
    assert.ok(
      result.errors.some((e) =>
        e.includes('No package inventories were checked'),
      ),
    );
    assert.ok(
      result.errors.some((e) =>
        e.includes('README.md: missing a complete package inventory'),
      ),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('rejects incomplete 1-row tables and 1-item colon lists unless marked as subset', () => {
  const rootUnmarked = createFixtureRepo({
    agents: [
      '| concern | owner |',
      '| --- | --- |',
      '| schemas | `packages/contracts` |',
      '',
      'packages/: contracts',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootUnmarked);
    const agentErrors = result.errors.filter((e) => e.startsWith('AGENTS.md:'));
    assert.equal(agentErrors.length, 2);
  } finally {
    rmSync(rootUnmarked, { recursive: true, force: true });
  }

  const rootMarked = createFixtureRepo({
    agents: [
      '<!-- package-inventory: subset -->',
      '| concern | owner |',
      '| --- | --- |',
      '| schemas | `packages/contracts` |',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootMarked);
    assert.deepEqual(result.errors, []);
  } finally {
    rmSync(rootMarked, { recursive: true, force: true });
  }
});

test('checks tables with prose/multiple packages in package cells without flagging prose-only command tables', () => {
  const rootIncomplete = createFixtureRepo({
    agents: [
      '| concern | owner |',
      '| --- | --- |',
      '| schemas | `packages/contracts` (schemas), `packages/ui` |',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootIncomplete);
    assert.ok(
      result.errors.some(
        (e) =>
          e.startsWith('AGENTS.md:') &&
          e.includes(
            'package enumeration does not mention packages/eslint-config',
          ),
      ),
      `Expected missing eslint-config error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(rootIncomplete, { recursive: true, force: true });
  }

  const rootCommandTable = createFixtureRepo({
    agents: [
      '| Command | What it does |',
      '| --- | --- |',
      '| `pnpm check` | Validates schemas from `packages/contracts`. |',
      '',
    ].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootCommandTable);
    assert.deepEqual(result.errors, []);
  } finally {
    rmSync(rootCommandTable, { recursive: true, force: true });
  }
});

test('rejects incomplete 1-item markdown bullet lists unless marked as subset, without flagging prose', () => {
  const rootBullet = createFixtureRepo({
    agents: ['- `packages/contracts`', ''].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootBullet);
    assert.ok(
      result.errors.some(
        (e) =>
          e.startsWith('AGENTS.md:') &&
          e.includes('package enumeration does not mention packages/eslint-config'),
      ),
      `Expected incomplete bullet list error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(rootBullet, { recursive: true, force: true });
  }

  const rootMarkedBullet = createFixtureRepo({
    agents: ['<!-- package-inventory: subset -->', '- `packages/contracts`', ''].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootMarkedBullet);
    assert.deepEqual(result.errors, []);
  } finally {
    rmSync(rootMarkedBullet, { recursive: true, force: true });
  }

  const rootProse = createFixtureRepo({
    agents: ['`packages/contracts` holds shared domain schemas.', ''].join('\n'),
  });
  try {
    const result = verifyInstructionsRoot(rootProse);
    assert.deepEqual(result.errors, []);
  } finally {
    rmSync(rootProse, { recursive: true, force: true });
  }
});

test('rejects docs/superpowers directory to enforce OpenSpec as the sole spec/plan store', () => {
  const root = createFixtureRepo();
  try {
    mkdirSync(join(root, 'docs', 'superpowers', 'plans'), { recursive: true });
    const result = verifyInstructionsRoot(root);
    assert.ok(
      result.errors.some((e) => e.includes('docs/superpowers/')),
      `Expected docs/superpowers/ error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
