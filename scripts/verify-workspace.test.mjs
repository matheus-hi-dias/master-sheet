import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyWorkspaceRoot } from './verify-workspace.mjs';

function writeJson(filePath, value) {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function createFixtureMonorepo() {
  const root = mkdtempSync(join(tmpdir(), 'master-sheet-verify-'));
  writeFileSync(
    join(root, 'pnpm-workspace.yaml'),
    "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
    'utf8',
  );

  mkdirSync(join(root, 'packages', 'eslint-config'), { recursive: true });
  writeJson(join(root, 'packages', 'eslint-config', 'package.json'), {
    name: '@master-sheet/eslint-config',
    private: true,
  });

  mkdirSync(join(root, 'packages', 'typescript-config'), { recursive: true });
  writeJson(join(root, 'packages', 'typescript-config', 'package.json'), {
    name: '@master-sheet/typescript-config',
    private: true,
  });

  mkdirSync(join(root, 'packages', 'contracts', 'src'), { recursive: true });
  writeJson(join(root, 'packages', 'contracts', 'package.json'), {
    name: '@master-sheet/contracts',
    private: true,
    scripts: {
      build: 'tsc',
      lint: 'eslint .',
      'check-types': 'tsc --noEmit',
      test: 'node --test',
    },
  });
  writeFileSync(
    join(root, 'packages', 'contracts', 'src', 'index.ts'),
    'export const ok = true;\n',
    'utf8',
  );

  mkdirSync(join(root, 'apps', 'web', 'src'), { recursive: true });
  writeJson(join(root, 'apps', 'web', 'package.json'), {
    name: '@master-sheet/web',
    private: true,
    scripts: {
      build: 'vite build',
      lint: 'eslint .',
      'check-types': 'tsc --noEmit',
      test: 'jest',
    },
  });
  writeFileSync(
    join(root, 'apps', 'web', 'src', 'index.ts'),
    'export const webReady = true;\n',
    'utf8',
  );

  return root;
}

test('passes for a valid derived runtime package and config-only packages', () => {
  const root = createFixtureMonorepo();
  try {
    const result = verifyWorkspaceRoot(root);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.runtimePackages, ['packages/contracts']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails closed when a synthetic runtime package has no allowed-dependency entry', () => {
  const root = createFixtureMonorepo();
  try {
    mkdirSync(join(root, 'packages', 'undeclared-pkg', 'src'), {
      recursive: true,
    });
    writeJson(join(root, 'packages', 'undeclared-pkg', 'package.json'), {
      name: '@master-sheet/undeclared-pkg',
      private: true,
      scripts: {
        build: 'tsc',
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'node --test',
      },
    });
    writeFileSync(
      join(root, 'packages', 'undeclared-pkg', 'src', 'index.ts'),
      'export const x = 1;\n',
      'utf8',
    );

    const result = verifyWorkspaceRoot(root);
    assert.ok(result.runtimePackages.includes('packages/undeclared-pkg'));
    assert.ok(
      result.errors.some(
        (error) =>
          error.includes('packages/undeclared-pkg') &&
          error.includes('no allowed-dependency entry'),
      ),
      `Expected undeclared package error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails when a package depends on an application', () => {
  const root = createFixtureMonorepo();
  try {
    writeJson(join(root, 'packages', 'contracts', 'package.json'), {
      name: '@master-sheet/contracts',
      private: true,
      scripts: {
        build: 'tsc',
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'node --test',
      },
      dependencies: {
        '@master-sheet/web': 'workspace:*',
      },
    });

    const result = verifyWorkspaceRoot(root);
    assert.ok(
      result.errors.some(
        (error) =>
          error.includes('packages/contracts') &&
          error.includes('must not depend on application "@master-sheet/web"'),
      ),
      `Expected app-dependency error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails when @master-sheet/* packages form a dependency cycle', () => {
  const root = createFixtureMonorepo();
  try {
    mkdirSync(join(root, 'packages', 'sheet-engine', 'src'), {
      recursive: true,
    });
    writeJson(join(root, 'packages', 'contracts', 'package.json'), {
      name: '@master-sheet/contracts',
      private: true,
      scripts: {
        build: 'tsc',
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'node --test',
      },
      dependencies: {
        '@master-sheet/sheet-engine': 'workspace:*',
      },
    });
    writeJson(join(root, 'packages', 'sheet-engine', 'package.json'), {
      name: '@master-sheet/sheet-engine',
      private: true,
      scripts: {
        build: 'tsc',
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'node --test',
      },
      dependencies: {
        '@master-sheet/contracts': 'workspace:*',
      },
    });

    const result = verifyWorkspaceRoot(root);
    assert.ok(
      result.errors.some((error) =>
        error.includes('Circular @master-sheet/* dependency detected'),
      ),
      `Expected cycle error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('scans mobile-style app directories without src/ and rejects cross-app imports', () => {
  const root = createFixtureMonorepo();
  try {
    mkdirSync(join(root, 'apps', 'mobile', 'app'), { recursive: true });
    writeJson(join(root, 'apps', 'mobile', 'package.json'), {
      name: '@master-sheet/mobile',
      private: true,
      scripts: {
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'jest',
      },
    });
    writeFileSync(
      join(root, 'apps', 'mobile', 'app', 'screen.tsx'),
      "import { something } from '@master-sheet/web';\nexport const x = something;\n",
      'utf8',
    );

    const result = verifyWorkspaceRoot(root);
    assert.ok(
      result.errors.some(
        (error) =>
          error.includes('apps/mobile/app/screen.tsx') &&
          error.includes('must not import from "@master-sheet/web"'),
      ),
      `Expected cross-app import error in mobile, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails when an application yields zero source files to scan', () => {
  const root = createFixtureMonorepo();
  try {
    mkdirSync(join(root, 'apps', 'mobile'), { recursive: true });
    writeJson(join(root, 'apps', 'mobile', 'package.json'), {
      name: '@master-sheet/mobile',
      private: true,
      scripts: {
        lint: 'eslint .',
        'check-types': 'tsc --noEmit',
        test: 'jest',
      },
    });

    const result = verifyWorkspaceRoot(root);
    assert.ok(
      result.errors.some(
        (error) =>
          error.includes('apps/mobile') &&
          error.includes('no source files found to scan'),
      ),
      `Expected empty source scan error, got: ${JSON.stringify(result.errors)}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
