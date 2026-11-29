import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_TOKENS = 40;
const MIN_LINES = 5;

const TARGET_ROOTS = [
  'apps/api/src',
  'apps/web/src',
  'apps/mobile/app',
  'apps/mobile/components',
  'apps/mobile/context',
  'apps/mobile/hooks',
  'apps/mobile/lib',
  'apps/mobile/services',
  'apps/mobile/types',
];

const IGNORE_PATTERNS = [
  '**/node_modules/**',
  '**/dist/**',
  '**/dist-test/**',
  '**/coverage/**',
  '**/.expo/**',
  '**/.turbo/**',
  '**/generated/**',
  '**/__tests__/**',
  '**/*.spec.*',
  '**/*.test.*',
  '**/*.d.ts',
  '**/*.config.*',
].join(',');

const require = createRequire(import.meta.url);

function resolveJscpdBin() {
  const pkgJsonPath = require.resolve('jscpd/package.json');
  const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  const binRel =
    typeof pkgJson.bin === 'string' ? pkgJson.bin : pkgJson.bin?.jscpd;

  if (!binRel) {
    throw new Error('Could not locate jscpd binary in jscpd/package.json.');
  }

  return resolve(dirname(pkgJsonPath), binRel);
}

function toPosixRelative(root, filePath) {
  const abs = resolve(root, filePath);
  return relative(root, abs).split(sep).join('/');
}

function summarizeReport(root, report) {
  const duplicates = Array.isArray(report?.duplicates) ? report.duplicates : [];
  const clones = duplicates
    .map((entry) => ({
      firstFile: toPosixRelative(root, entry.firstFile?.name ?? ''),
      secondFile: toPosixRelative(root, entry.secondFile?.name ?? ''),
      lines: Number(entry.lines ?? 0),
      tokens: Number(entry.tokens ?? 0),
    }))
    .sort((a, b) => {
      const firstCmp = a.firstFile.localeCompare(b.firstFile);
      if (firstCmp !== 0) return firstCmp;
      const secondCmp = a.secondFile.localeCompare(b.secondFile);
      if (secondCmp !== 0) return secondCmp;
      return b.lines - a.lines;
    });

  const totalStats = report?.statistics?.total;
  const cloneCount = Number(totalStats?.clones ?? clones.length);
  const duplicatedLines = Number(
    totalStats?.duplicatedLines ??
      clones.reduce((sum, item) => sum + item.lines, 0),
  );

  return { cloneCount, duplicatedLines, clones };
}

function runJscpd(root) {
  const existingTargets = TARGET_ROOTS.map((rel) => join(root, rel)).filter(
    (abs) => existsSync(abs),
  );

  if (existingTargets.length === 0) {
    throw new Error('No application source roots found for jscpd scan.');
  }

  const jscpdBin = resolveJscpdBin();
  const outputDir = mkdtempSync(join(tmpdir(), 'master-sheet-jscpd-'));

  try {
    const args = [
      jscpdBin,
      '--min-tokens',
      String(MIN_TOKENS),
      '--min-lines',
      String(MIN_LINES),
      '--reporters',
      'json',
      '--output',
      outputDir,
      '--silent',
      '--ignore',
      IGNORE_PATTERNS,
      ...existingTargets,
    ];

    const result = spawnSync(process.execPath, args, {
      cwd: root,
      encoding: 'utf8',
    });

    if (result.error) {
      throw result.error;
    }

    const reportPath = join(outputDir, 'jscpd-report.json');
    if (!existsSync(reportPath)) {
      throw new Error(
        `jscpd did not emit ${reportPath} (exit ${result.status}): ${result.stderr || result.stdout}`,
      );
    }

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    return summarizeReport(root, report);
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = join(root, 'scripts', 'duplication.baseline.json');
const updateBaseline = process.argv.includes('--update-baseline');

const summary = runJscpd(root);

if (updateBaseline) {
  const nextBaseline = {
    minTokens: MIN_TOKENS,
    minLines: MIN_LINES,
    maxClones: summary.cloneCount,
    maxDuplicatedLines: summary.duplicatedLines,
    clones: summary.clones,
  };
  writeFileSync(
    baselinePath,
    `${JSON.stringify(nextBaseline, null, 2)}\n`,
    'utf8',
  );
  console.log(
    `Updated scripts/duplication.baseline.json (${summary.cloneCount} clone(s), ${summary.duplicatedLines} duplicated line(s)).`,
  );
} else {
  if (!existsSync(baselinePath)) {
    console.error(
      'error: scripts/duplication.baseline.json is missing. Run `node scripts/check-duplication.mjs --update-baseline`.',
    );
    process.exitCode = 1;
  } else {
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
    const errors = [];

    if (
      typeof baseline.maxClones !== 'number' ||
      typeof baseline.maxDuplicatedLines !== 'number'
    ) {
      errors.push(
        'scripts/duplication.baseline.json must declare numeric "maxClones" and "maxDuplicatedLines".',
      );
    } else {
      if (summary.cloneCount > baseline.maxClones) {
        errors.push(
          `Duplication clone count increased from baseline ${baseline.maxClones} to ${summary.cloneCount}. Extract shared logic into packages/ instead of copy-pasting across apps.`,
        );
      }

      if (summary.duplicatedLines > baseline.maxDuplicatedLines) {
        errors.push(
          `Duplicated line count increased from baseline ${baseline.maxDuplicatedLines} to ${summary.duplicatedLines}. Extract shared logic into packages/ instead of copy-pasting across apps.`,
        );
      }
    }

    if (errors.length > 0) {
      for (const error of errors) {
        console.error(`error: ${error}`);
      }
      for (const clone of summary.clones) {
        console.error(
          `  clone: ${clone.firstFile} <-> ${clone.secondFile} (${clone.lines} lines, ${clone.tokens} tokens)`,
        );
      }
      process.exitCode = 1;
    } else {
      console.log(
        `Duplication check OK (${summary.cloneCount}/${baseline.maxClones} clone(s), ${summary.duplicatedLines}/${baseline.maxDuplicatedLines} duplicated line(s)).`,
      );
    }
  }
}
