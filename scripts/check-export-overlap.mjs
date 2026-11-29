import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_SOURCE_ROOTS = {
  api: 'apps/api/src',
  web: 'apps/web/src',
  mobile: 'apps/mobile',
};

const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'dist-test',
  'coverage',
  '.expo',
  '.turbo',
  '.vscode',
  'assets',
  'public',
  'prisma',
  'test',
  '__tests__',
  'generated',
]);

const EXPORT_DECL_RE =
  /^\s*export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/gm;

function collectSourceFiles(dir, files = []) {
  if (!existsSync(dir)) {
    return files;
  }

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        collectSourceFiles(join(dir, entry.name), files);
      }
      continue;
    }

    if (!/\.(?:ts|tsx)$/.test(entry.name)) {
      continue;
    }

    if (/(?:\.test|\.spec|\.d|\.config)\.(?:ts|tsx)$/.test(entry.name)) {
      continue;
    }

    files.push(join(dir, entry.name));
  }

  return files;
}

function toPosixRelative(root, filePath) {
  return relative(root, filePath).split(sep).join('/');
}

export function scanExportOverlaps(targetRoot) {
  const bySymbol = new Map();

  for (const [app, relativeRoot] of Object.entries(APP_SOURCE_ROOTS)) {
    const files = collectSourceFiles(join(targetRoot, relativeRoot));
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const relPath = toPosixRelative(targetRoot, file);
      for (const match of source.matchAll(EXPORT_DECL_RE)) {
        const symbol = match[1];
        if (!bySymbol.has(symbol)) {
          bySymbol.set(symbol, new Map());
        }
        const appMap = bySymbol.get(symbol);
        if (!appMap.has(app)) {
          appMap.set(app, []);
        }
        appMap.get(app).push(relPath);
      }
    }
  }

  const overlaps = new Map();
  for (const [symbol, appMap] of [...bySymbol.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (appMap.size >= 2) {
      const sortedApps = {};
      for (const app of [...appMap.keys()].sort()) {
        sortedApps[app] = [...appMap.get(app)].sort();
      }
      overlaps.set(symbol, sortedApps);
    }
  }

  return overlaps;
}

export function checkExportOverlap(targetRoot) {
  const errors = [];
  const baselinePath = join(
    targetRoot,
    'scripts',
    'duplicate-exports.baseline.json',
  );

  if (!existsSync(baselinePath)) {
    errors.push(
      'scripts/duplicate-exports.baseline.json is missing. Commit a reasoned baseline before running this check.',
    );
    return { errors, overlapCount: 0 };
  }

  let baseline;
  try {
    baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  } catch (error) {
    errors.push(
      `scripts/duplicate-exports.baseline.json is not valid JSON (${error.message}).`,
    );
    return { errors, overlapCount: 0 };
  }

  if (
    !baseline ||
    typeof baseline.expectedCount !== 'number' ||
    !Array.isArray(baseline.entries)
  ) {
    errors.push(
      'scripts/duplicate-exports.baseline.json must contain numeric "expectedCount" and array "entries".',
    );
    return { errors, overlapCount: 0 };
  }

  if (baseline.entries.length !== baseline.expectedCount) {
    errors.push(
      `scripts/duplicate-exports.baseline.json length (${baseline.entries.length}) does not match expectedCount (${baseline.expectedCount}). Update expectedCount explicitly when changing the baseline.`,
    );
  }

  const baselinedBySymbol = new Map();
  for (const entry of baseline.entries) {
    if (
      !entry ||
      typeof entry.symbol !== 'string' ||
      entry.symbol.trim() === ''
    ) {
      errors.push(
        'scripts/duplicate-exports.baseline.json contains an entry without a valid "symbol".',
      );
      continue;
    }

    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
      errors.push(
        `scripts/duplicate-exports.baseline.json entry "${entry.symbol}" must include a non-empty "reason".`,
      );
    }

    if (baselinedBySymbol.has(entry.symbol)) {
      errors.push(
        `scripts/duplicate-exports.baseline.json contains duplicate entry for "${entry.symbol}".`,
      );
      continue;
    }

    baselinedBySymbol.set(entry.symbol, entry);
  }

  const overlaps = scanExportOverlaps(targetRoot);

  for (const [symbol, locations] of overlaps.entries()) {
    if (!baselinedBySymbol.has(symbol)) {
      const details = Object.entries(locations)
        .map(([app, files]) => `${app}: ${files.join(', ')}`)
        .join(' | ');
      errors.push(
        `Unexpected cross-application exported symbol "${symbol}" (${details}). Move shared domain logic to a package under packages/ or, if deliberately app-local, baseline it with a reason in scripts/duplicate-exports.baseline.json.`,
      );
    }
  }

  for (const [symbol] of baselinedBySymbol.entries()) {
    if (!overlaps.has(symbol)) {
      errors.push(
        `Baselined export overlap "${symbol}" no longer exists across applications. Remove it from scripts/duplicate-exports.baseline.json and decrement expectedCount.`,
      );
    }
  }

  return { errors, overlapCount: overlaps.size };
}

const isEntrypoint =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { errors, overlapCount } = checkExportOverlap(root);

  if (errors.length === 0) {
    console.log(
      `Export-overlap check OK (${overlapCount} baselined overlap(s), 0 unexpected).`,
    );
  } else {
    for (const error of errors) {
      console.error(`error: ${error}`);
    }
    process.exitCode = 1;
  }
}
