import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNextBaseline,
  compareClones,
  computeCloneId,
  toPosixRelative,
} from './check-duplication.mjs';

function makeClone(firstFile, secondFile, fragment, lines = 10, tokens = 50) {
  return {
    id: computeCloneId(firstFile, secondFile, fragment),
    firstFile,
    secondFile,
    lines,
    tokens,
  };
}

test('toPosixRelative strips Windows extended-length \\\\?\\ prefix', () => {
  const rel = toPosixRelative(
    'C:\\GitHub\\master-sheet',
    '\\\\?\\C:\\GitHub\\master-sheet\\apps\\api\\src\\auth\\auth.controller.ts',
  );
  assert.equal(rel, 'apps/api/src/auth/auth.controller.ts');
});

test('toPosixRelative resolves POSIX absolute and relative paths', () => {
  const root = '/home/runner/work/master-sheet/master-sheet';
  assert.equal(
    toPosixRelative(
      root,
      `${root}/apps/api/src/auth/auth.controller.ts`,
    ),
    'apps/api/src/auth/auth.controller.ts',
  );
  assert.equal(
    toPosixRelative(root, 'apps/api/src/auth/auth.controller.ts'),
    'apps/api/src/auth/auth.controller.ts',
  );
});

test('compareClones passes when observed clones match baseline with reasons', () => {
  const c1 = makeClone('apps/a/one.ts', 'apps/a/one.ts', 'const a = 1;');
  const c2 = makeClone('apps/b/two.ts', 'apps/c/three.ts', 'const b = 2;');

  const result = compareClones([c1, c2], {
    expectedCount: 2,
    clones: [
      { ...c1, reason: 'Intentional controller boilerplate.' },
      { ...c2, reason: 'Platform-specific form wrapper.' },
    ],
  });

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.newClones, []);
  assert.deepEqual(result.staleEntries, []);
  assert.deepEqual(result.missingReasonEntries, []);
});

test('compareClones fails on new clone and stale entry even when total count is unchanged', () => {
  const oldClone = makeClone('apps/a/old.ts', 'apps/b/old.ts', 'old block');
  const newClone = makeClone('apps/a/new.ts', 'apps/b/new.ts', 'new block');

  const result = compareClones([newClone], {
    expectedCount: 1,
    clones: [{ ...oldClone, reason: 'Previously tolerated clone.' }],
  });

  assert.equal(result.newClones.length, 1);
  assert.equal(result.staleEntries.length, 1);
  assert.ok(result.errors.some((e) => e.includes('New unbaselined clone')));
  assert.ok(
    result.errors.some((e) => e.includes('Stale duplication baseline entry')),
  );
});

test('compareClones fails on stale entry when duplication was removed', () => {
  const c1 = makeClone('apps/a/one.ts', 'apps/b/one.ts', 'block 1');
  const result = compareClones([], {
    expectedCount: 1,
    clones: [{ ...c1, reason: 'Wait for removal.' }],
  });

  assert.equal(result.staleEntries.length, 1);
  assert.ok(
    result.errors.some((e) => e.includes('remove it from scripts/duplication.baseline.json')),
  );
});

test('compareClones fails when reason is missing/blank or expectedCount mismatches', () => {
  const c1 = makeClone('apps/a/one.ts', 'apps/b/one.ts', 'block 1');
  const result = compareClones([c1], {
    expectedCount: 99,
    clones: [{ ...c1, reason: '   ' }],
  });

  assert.equal(result.missingReasonEntries.length, 1);
  assert.ok(result.errors.some((e) => e.includes('missing a non-empty "reason"')));
  assert.ok(result.errors.some((e) => e.includes('expectedCount (99)')));
});

test('buildNextBaseline carries forward reasons by id and blanks new clones', () => {
  const kept = makeClone('apps/a/kept.ts', 'apps/b/kept.ts', 'kept');
  const added = makeClone('apps/a/added.ts', 'apps/b/added.ts', 'added');

  const next = buildNextBaseline([kept, added], {
    expectedCount: 1,
    clones: [{ ...kept, reason: 'Kept intentionally.' }],
  });

  assert.equal(next.expectedCount, 2);
  assert.equal(next.clones[0].reason, 'Kept intentionally.');
  assert.equal(next.clones[1].reason, '');
});
