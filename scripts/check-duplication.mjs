import { createHash } from 'node:crypto';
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
import { dirname, join, posix, resolve, win32 } from 'node:path';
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

function stripExtendedPrefix(value) {
  return String(value ?? '').replace(/^\\\\\?\\/, '');
}

function isWindowsPath(value) {
  return /^[A-Za-z]:[\\/]/.test(value) || value.includes('\\');
}

export function toPosixRelative(root, filePath) {
  const cleanRoot = stripExtendedPrefix(root);
  const cleanFile = stripExtendedPrefix(filePath);

  if (isWindowsPath(cleanRoot) || isWindowsPath(cleanFile)) {
    const abs = win32.resolve(cleanRoot, cleanFile);
    return win32.relative(cleanRoot, abs).split(win32.sep).join('/');
  }

  const abs = posix.resolve(cleanRoot, cleanFile);
  return posix.relative(cleanRoot, abs);
}

export function computeCloneId(firstFile, secondFile, fragment) {
  const [a, b] = [firstFile, secondFile].sort((x, y) => x.localeCompare(y));
  const normalizedFragment = String(fragment ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  return createHash('sha1')
    .update(`${a}\0${b}\0${normalizedFragment}`)
    .digest('hex')
    .slice(0, 12);
}

function summarizeReport(root, report) {
  const duplicates = Array.isArray(report?.duplicates) ? report.duplicates : [];
  const clones = duplicates
    .map((entry) => {
      const rawA = toPosixRelative(root, entry.firstFile?.name ?? '');
      const rawB = toPosixRelative(root, entry.secondFile?.name ?? '');
      const [firstFile, secondFile] = [rawA, rawB].sort((x, y) =>
        x.localeCompare(y),
      );

      return {
        id: computeCloneId(firstFile, secondFile, entry.fragment ?? ''),
        firstFile,
        secondFile,
        lines: Number(entry.lines ?? 0),
        tokens: Number(entry.tokens ?? 0),
      };
    })
    .sort((a, b) => {
      const firstCmp = a.firstFile.localeCompare(b.firstFile);
      if (firstCmp !== 0) return firstCmp;
      const secondCmp = a.secondFile.localeCompare(b.secondFile);
      if (secondCmp !== 0) return secondCmp;
      const lineCmp = b.lines - a.lines;
      if (lineCmp !== 0) return lineCmp;
      return a.id.localeCompare(b.id);
    });

  const totalStats = report?.statistics?.total;
  const cloneCount = clones.length;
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
      '--absolute',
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

export function buildNextBaseline(observedClones, previousBaseline) {
  const reasonQueuesById = new Map();
  if (Array.isArray(previousBaseline?.clones)) {
    for (const entry of previousBaseline.clones) {
      if (
        typeof entry?.id === 'string' &&
        typeof entry?.reason === 'string' &&
        entry.reason.trim().length > 0
      ) {
        const list = reasonQueuesById.get(entry.id) ?? [];
        list.push(entry.reason.trim());
        reasonQueuesById.set(entry.id, list);
      }
    }
  }

  const clones = observedClones.map((clone) => {
    const queue = reasonQueuesById.get(clone.id);
    const reason = queue && queue.length > 0 ? queue.shift() : '';
    return {
      id: clone.id,
      firstFile: clone.firstFile,
      secondFile: clone.secondFile,
      lines: clone.lines,
      tokens: clone.tokens,
      reason,
    };
  });

  return {
    minTokens: MIN_TOKENS,
    minLines: MIN_LINES,
    expectedCount: clones.length,
    clones,
  };
}

export function compareClones(observedClones, baseline) {
  const errors = [];
  const newClones = [];
  const staleEntries = [];
  const missingReasonEntries = [];

  if (
    typeof baseline?.expectedCount !== 'number' ||
    !Array.isArray(baseline?.clones)
  ) {
    errors.push(
      'scripts/duplication.baseline.json must declare numeric "expectedCount" and a "clones" array. Run `node scripts/check-duplication.mjs --update-baseline`.',
    );
    return { errors, newClones, staleEntries, missingReasonEntries };
  }

  if (baseline.clones.length !== baseline.expectedCount) {
    errors.push(
      `scripts/duplication.baseline.json expectedCount (${baseline.expectedCount}) does not match clones.length (${baseline.clones.length}).`,
    );
  }

  const baselineById = new Map();
  for (const entry of baseline.clones) {
    if (typeof entry?.id !== 'string' || entry.id.trim().length === 0) {
      errors.push(
        `Baseline clone entry (${entry?.firstFile ?? '?'} <-> ${entry?.secondFile ?? '?'}) is missing a non-empty "id". Run --update-baseline.`,
      );
      continue;
    }

    if (typeof entry.reason !== 'string' || entry.reason.trim().length === 0) {
      missingReasonEntries.push(entry);
      errors.push(
        `Baseline clone ${entry.id} (${entry.firstFile} <-> ${entry.secondFile}) is missing a non-empty "reason".`,
      );
    }

    const bucket = baselineById.get(entry.id) ?? [];
    bucket.push(entry);
    baselineById.set(entry.id, bucket);
  }

  const observedById = new Map();
  for (const clone of observedClones) {
    const bucket = observedById.get(clone.id) ?? [];
    bucket.push(clone);
    observedById.set(clone.id, bucket);
  }

  for (const [id, observedList] of observedById.entries()) {
    const baseList = baselineById.get(id) ?? [];
    const extraCount = observedList.length - baseList.length;
    if (extraCount > 0) {
      for (let i = 0; i < extraCount; i += 1) {
        const clone = observedList[baseList.length + i];
        newClones.push(clone);
        errors.push(
          `New unbaselined clone ${clone.id}: ${clone.firstFile} <-> ${clone.secondFile} (${clone.lines} lines, ${clone.tokens} tokens). Extract shared logic into packages/ instead of copy-pasting.`,
        );
      }
    }
  }

  for (const [id, baseList] of baselineById.entries()) {
    const observedList = observedById.get(id) ?? [];
    const staleCount = baseList.length - observedList.length;
    if (staleCount > 0) {
      for (let i = 0; i < staleCount; i += 1) {
        const entry = baseList[observedList.length + i];
        staleEntries.push(entry);
        errors.push(
          `Stale duplication baseline entry ${entry.id} (${entry.firstFile} <-> ${entry.secondFile}): clone no longer exists — remove it from scripts/duplication.baseline.json and decrement expectedCount.`,
        );
      }
    }
  }

  return { errors, newClones, staleEntries, missingReasonEntries };
}

const isDirectExecution =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const baselinePath = join(root, 'scripts', 'duplication.baseline.json');
  const updateBaseline = process.argv.includes('--update-baseline');

  const summary = runJscpd(root);

  if (updateBaseline) {
    const previousBaseline = existsSync(baselinePath)
      ? JSON.parse(readFileSync(baselinePath, 'utf8'))
      : null;
    const nextBaseline = buildNextBaseline(summary.clones, previousBaseline);
    writeFileSync(
      baselinePath,
      `${JSON.stringify(nextBaseline, null, 2)}\n`,
      'utf8',
    );
    const missingReasons = nextBaseline.clones.filter(
      (entry) => entry.reason.trim().length === 0,
    ).length;
    console.log(
      `Updated scripts/duplication.baseline.json (${nextBaseline.expectedCount} clone(s), ${missingReasons} needing a reason).`,
    );
  } else if (!existsSync(baselinePath)) {
    console.error(
      'error: scripts/duplication.baseline.json is missing. Run `node scripts/check-duplication.mjs --update-baseline`.',
    );
    process.exitCode = 1;
  } else {
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
    const result = compareClones(summary.clones, baseline);

    if (result.errors.length > 0) {
      for (const error of result.errors) {
        console.error(`error: ${error}`);
      }
      process.exitCode = 1;
    } else {
      console.log(
        `Duplication check OK (${summary.cloneCount}/${baseline.expectedCount} reasoned clone(s), ${summary.duplicatedLines} duplicated line(s)).`,
      );
    }
  }
}
