import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import {
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_TASKS = ['lint', 'check-types', 'test'];
const FULL_TASKS = [...APP_TASKS, 'build'];
const MOBILE_APP = 'apps/mobile';

/**
 * Packages under `packages/` that export shared ESLint or TypeScript
 * configuration only and ship no runtime source code. They are exempt from
 * runtime build/test/platform-import rules, while any other directory under
 * `packages/` is automatically treated as a runtime shared package.
 */
export const CONFIG_ONLY_PACKAGES = new Set([
  'packages/eslint-config',
  'packages/typescript-config',
]);

export const SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS = {
  'packages/api-client': ['@master-sheet/contracts'],
  'packages/contracts': [],
  'packages/design-tokens': [],
  'packages/sheet-engine': ['@master-sheet/contracts'],
  'packages/ui': ['@master-sheet/design-tokens'],
};

const SHARED_PACKAGE_ALLOWED_PLATFORM_IMPORTS = {
  'packages/ui': ['react-native', 'react-native-svg'],
};

const APP_PACKAGES = {
  'apps/api': '@master-sheet/api',
  'apps/mobile': '@master-sheet/mobile',
  'apps/web': '@master-sheet/web',
};

const APP_PACKAGE_NAMES = new Set(Object.values(APP_PACKAGES));

const SOURCE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
]);

const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'dist-test',
  'coverage',
  '.expo',
  '.turbo',
]);

const FORBIDDEN_SHARED_IMPORTS = [
  'fs',
  'path',
  'os',
  'crypto',
  'react-native',
  'react-native-svg',
];

const IMPORT_RE =
  /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;

function readWorkspacePatterns(root, addError) {
  const workspaceFile = join(root, 'pnpm-workspace.yaml');
  if (!existsSync(workspaceFile)) {
    addError('pnpm-workspace.yaml is missing at the repository root.');
    return [];
  }

  const patterns = [];
  let readingPackages = false;

  for (const line of readFileSync(workspaceFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (/^packages\s*:/.test(trimmed)) {
      readingPackages = true;
      continue;
    }

    if (!readingPackages) {
      continue;
    }

    const match = trimmed.match(
      /^-\s*(?:"([^"]+)"|'([^']+)'|([^#]+?))\s*(?:#.*)?$/,
    );

    if (match) {
      patterns.push((match[1] ?? match[2] ?? match[3]).trim());
      continue;
    }

    if (!trimmed.startsWith('-')) {
      readingPackages = false;
    }
  }

  if (patterns.length === 0) {
    addError('pnpm-workspace.yaml does not declare any workspace packages.');
  }

  return patterns;
}

function expandPattern(root, pattern, addError) {
  const normalized = pattern.replace(/\\/g, '/').replace(/\/+$/, '');
  const segments = normalized.split('/').filter(Boolean);
  let current = [root];

  for (const segment of segments) {
    if (segment === '**') {
      addError(`Unsupported workspace glob segment "**" in "${pattern}".`);
      return [];
    }

    const next = [];

    for (const base of current) {
      if (!existsSync(base)) {
        continue;
      }

      if (segment === '*') {
        for (const entry of readdirSync(base, { withFileTypes: true })) {
          if (entry.isDirectory()) {
            next.push(join(base, entry.name));
          }
        }
        continue;
      }

      const candidate = join(base, segment);

      if (existsSync(candidate) && statSync(candidate).isDirectory()) {
        next.push(candidate);
      }
    }

    current = next;
  }

  return current;
}

function collectWorkspaces(root, patterns, addError) {
  const included = [];
  const excluded = [];

  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      excluded.push(...expandPattern(root, pattern.slice(1), addError));
      continue;
    }

    included.push(...expandPattern(root, pattern, addError));
  }

  const excludedPaths = new Set(
    excluded.map((dir) => resolve(dir).toLowerCase()),
  );
  const seen = new Set();
  const workspaces = [];

  for (const dir of included) {
    const key = resolve(dir).toLowerCase();

    if (excludedPaths.has(key) || seen.has(key)) {
      continue;
    }

    seen.add(key);
    workspaces.push(dir);
  }

  return workspaces.sort((a, b) => a.localeCompare(b));
}

function relativeWorkspacePath(root, dir) {
  return relative(root, dir).split(sep).join('/');
}

function deriveRuntimeSharedPackages(root, addError) {
  const packagesDir = join(root, 'packages');
  if (!existsSync(packagesDir)) {
    return {
      runtimeSharedPackages: new Set(),
      configOnlyPackages: new Set(),
    };
  }

  const runtimeSharedPackages = new Set();
  const configOnlyPackages = new Set();

  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const workspacePath = `packages/${entry.name}`;
    if (CONFIG_ONLY_PACKAGES.has(workspacePath)) {
      configOnlyPackages.add(workspacePath);
    } else {
      runtimeSharedPackages.add(workspacePath);
    }

    if (
      !runtimeSharedPackages.has(workspacePath) &&
      !configOnlyPackages.has(workspacePath)
    ) {
      addError(
        `${workspacePath}: package directory is neither a runtime shared package nor classified as configuration-only.`,
      );
    }
  }

  return { runtimeSharedPackages, configOnlyPackages };
}

function listSourceFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }

  const files = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        files.push(...listSourceFiles(join(dir, entry.name)));
      }
      continue;
    }

    if (SOURCE_EXTENSIONS.has(extname(entry.name))) {
      files.push(join(dir, entry.name));
    }
  }

  return files;
}

function readImports(file) {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(IMPORT_RE)].map((match) => match[1]);
}

function isInside(parent, target) {
  const path = relative(parent, target);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}

function isForbiddenSharedImport(specifier, allowedPlatformImports = []) {
  return (
    specifier.startsWith('node:') ||
    specifier.startsWith('@nestjs/') ||
    specifier.startsWith('expo-') ||
    (FORBIDDEN_SHARED_IMPORTS.includes(specifier) &&
      !allowedPlatformImports.includes(specifier))
  );
}

function readManifest(root, dir, addError, { reportErrors = true } = {}) {
  const workspacePath = relativeWorkspacePath(root, dir);
  const manifestPath = join(dir, 'package.json');

  if (!existsSync(manifestPath)) {
    if (reportErrors) {
      addError(`${workspacePath}: workspace directory has no package.json.`);
    }
    return null;
  }

  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    if (reportErrors) {
      addError(
        `${workspacePath}: package.json is not valid JSON (${error.message}).`,
      );
    }
    return null;
  }
}

function verifyNoPackageDependsOnApp(workspacePath, manifest, addError) {
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const deps = manifest[section] ?? {};
    for (const dependency of Object.keys(deps)) {
      if (APP_PACKAGE_NAMES.has(dependency)) {
        addError(
          `${workspacePath}: package must not depend on application "${dependency}" (found in ${section}).`,
        );
      }
    }
  }
}

function verifyWorkspaceTasks(workspacePath, manifest, runtimeSharedPackages, addError) {
  const isRuntimeShared = runtimeSharedPackages.has(workspacePath);

  if (!isRuntimeShared && !workspacePath.startsWith('apps/')) {
    return;
  }

  const requiredTasks = isRuntimeShared
    ? FULL_TASKS
    : workspacePath === MOBILE_APP
      ? APP_TASKS
      : FULL_TASKS;
  const scripts = manifest.scripts ?? {};

  for (const task of requiredTasks) {
    if (typeof scripts[task] !== 'string' || scripts[task].trim() === '') {
      addError(`${workspacePath}: missing required "${task}" script.`);
    }
  }
}

function verifyBoundaries(
  root,
  dir,
  manifest,
  runtimeSharedPackages,
  allowedDepsMap,
  addError,
) {
  const workspacePath = relativeWorkspacePath(root, dir);

  if (workspacePath.startsWith('packages/')) {
    verifyNoPackageDependsOnApp(workspacePath, manifest, addError);
  }

  if (runtimeSharedPackages.has(workspacePath)) {
    const hasAllowedEntry = Object.prototype.hasOwnProperty.call(
      allowedDepsMap,
      workspacePath,
    );

    if (!hasAllowedEntry) {
      addError(
        `${workspacePath}: no allowed-dependency entry. Declare its permitted @master-sheet/* dependencies in SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS (use [] for a leaf).`,
      );
    }

    const allowedWorkspacePackages = hasAllowedEntry
      ? allowedDepsMap[workspacePath]
      : [];
    const allowedPlatformImports =
      SHARED_PACKAGE_ALLOWED_PLATFORM_IMPORTS[workspacePath] ?? [];
    const runtimeDependencies = {
      ...(manifest.dependencies ?? {}),
      ...(manifest.peerDependencies ?? {}),
    };

    if (hasAllowedEntry) {
      for (const dependency of Object.keys(runtimeDependencies)) {
        if (
          !dependency.startsWith('@master-sheet/') ||
          APP_PACKAGE_NAMES.has(dependency)
        ) {
          continue;
        }

        if (!allowedWorkspacePackages.includes(dependency)) {
          addError(
            `${workspacePath}: shared package must not depend on workspace package "${dependency}".`,
          );
        }
      }
    }

    const sourceFiles = listSourceFiles(join(dir, 'src'));

    for (const file of sourceFiles) {
      const filePath = relativeWorkspacePath(root, file);
      const source = readFileSync(file, 'utf8');

      if (/\b(?:window|document)\s*\./.test(source)) {
        addError(
          `${filePath}: shared packages must not access DOM globals (window/document).`,
        );
      }

      for (const specifier of readImports(file)) {
        if (isForbiddenSharedImport(specifier, allowedPlatformImports)) {
          addError(
            `${filePath}: shared packages must not import platform module "${specifier}".`,
          );
          continue;
        }

        if (APP_PACKAGE_NAMES.has(specifier)) {
          addError(
            `${filePath}: shared package must not import application "${specifier}".`,
          );
          continue;
        }

        if (specifier.startsWith('@master-sheet/')) {
          if (hasAllowedEntry) {
            const isAllowed = allowedWorkspacePackages.some(
              (packageName) =>
                specifier === packageName ||
                specifier.startsWith(`${packageName}/`),
            );

            if (!isAllowed) {
              addError(
                `${filePath}: shared package must not import workspace package "${specifier}".`,
              );
            }
          }
          continue;
        }

        if (specifier.startsWith('.')) {
          const target = resolve(dirname(file), specifier);

          if (!isInside(dir, target)) {
            addError(
              `${filePath}: shared package import "${specifier}" escapes its package.`,
            );
          }
        }
      }
    }

    return;
  }

  if (!(workspacePath in APP_PACKAGES)) {
    return;
  }

  const sourceFiles = listSourceFiles(join(dir, 'src'));

  for (const file of sourceFiles) {
    const filePath = relativeWorkspacePath(root, file);

    for (const specifier of readImports(file)) {
      const targetApp = Object.entries(APP_PACKAGES).find(
        ([, packageName]) =>
          specifier === packageName || specifier.startsWith(`${packageName}/`),
      );

      if (targetApp && targetApp[0] !== workspacePath) {
        addError(
          `${filePath}: application must not import from "${targetApp[1]}".`,
        );
        continue;
      }

      if (!specifier.startsWith('.')) {
        continue;
      }

      const target = resolve(dirname(file), specifier);
      const importedApp = Object.keys(APP_PACKAGES).find((appPath) =>
        isInside(join(root, appPath), target),
      );

      if (importedApp && importedApp !== workspacePath) {
        addError(
          `${filePath}: application must not import from "${importedApp}" via "${specifier}".`,
        );
      }
    }
  }
}

function verifyDependencyCycles(manifestsByName, addError) {
  const state = new Map(); // undefined = unvisited, 1 = visiting, 2 = visited
  const stack = [];
  const reportedCycles = new Set();

  function dfs(packageName) {
    state.set(packageName, 1);
    stack.push(packageName);

    const node = manifestsByName.get(packageName);
    const deps = node ? node.deps : [];

    for (const dep of deps) {
      if (!manifestsByName.has(dep)) {
        continue;
      }

      const depState = state.get(dep);
      if (depState === 1) {
        const cycleStart = stack.indexOf(dep);
        const cycle = [...stack.slice(cycleStart), dep];
        const canonicalKey = [...cycle.slice(0, -1)].sort().join('->');
        if (!reportedCycles.has(canonicalKey)) {
          reportedCycles.add(canonicalKey);
          addError(
            `Circular @master-sheet/* dependency detected: ${cycle.join(' -> ')}.`,
          );
        }
        continue;
      }

      if (!depState) {
        dfs(dep);
      }
    }

    stack.pop();
    state.set(packageName, 2);
  }

  for (const packageName of [...manifestsByName.keys()].sort()) {
    if (!state.get(packageName)) {
      dfs(packageName);
    }
  }
}

export function verifyWorkspaceRoot(
  targetRoot,
  { allowedDepsMap = SHARED_PACKAGE_ALLOWED_WORKSPACE_DEPS } = {},
) {
  const errors = [];
  const addError = (message) => {
    errors.push(message);
  };

  const patterns = readWorkspacePatterns(targetRoot, addError);
  if (patterns.length === 0) {
    return { errors, workspaceCount: 0, runtimePackages: [] };
  }

  const workspaces = collectWorkspaces(targetRoot, patterns, addError);
  if (workspaces.length === 0) {
    addError('No workspace directories matched pnpm-workspace.yaml.');
  }

  const { runtimeSharedPackages, configOnlyPackages } =
    deriveRuntimeSharedPackages(targetRoot, addError);

  const workspacePathSet = new Set(
    workspaces.map((dir) => relativeWorkspacePath(targetRoot, dir)),
  );
  for (const runtimePath of runtimeSharedPackages) {
    if (!workspacePathSet.has(runtimePath)) {
      addError(
        `${runtimePath}: directory under packages/ is not included in pnpm-workspace.yaml.`,
      );
    }
  }

  const manifestsByName = new Map();

  for (const dir of workspaces) {
    const workspacePath = relativeWorkspacePath(targetRoot, dir);
    const manifest = readManifest(targetRoot, dir, addError);
    if (!manifest) {
      continue;
    }

    if (!configOnlyPackages.has(workspacePath)) {
      verifyWorkspaceTasks(
        workspacePath,
        manifest,
        runtimeSharedPackages,
        addError,
      );
    }

    verifyBoundaries(
      targetRoot,
      dir,
      manifest,
      runtimeSharedPackages,
      allowedDepsMap,
      addError,
    );

    if (
      typeof manifest.name === 'string' &&
      manifest.name.startsWith('@master-sheet/') &&
      !configOnlyPackages.has(workspacePath)
    ) {
      const runtimeDeps = {
        ...(manifest.dependencies ?? {}),
        ...(manifest.peerDependencies ?? {}),
      };
      const workspaceDeps = Object.keys(runtimeDeps)
        .filter((dep) => dep.startsWith('@master-sheet/'))
        .sort();
      manifestsByName.set(manifest.name, {
        workspacePath,
        deps: workspaceDeps,
      });
    }
  }

  verifyDependencyCycles(manifestsByName, addError);

  return {
    errors,
    workspaceCount: workspaces.length,
    runtimePackages: [...runtimeSharedPackages].sort(),
  };
}

const isEntrypoint =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const rootArgIndex = process.argv.indexOf('--root');
  const targetRoot =
    rootArgIndex !== -1 && process.argv[rootArgIndex + 1]
      ? resolve(process.argv[rootArgIndex + 1])
      : defaultRoot;

  const { errors, workspaceCount, runtimePackages } =
    verifyWorkspaceRoot(targetRoot);

  if (errors.length === 0) {
    console.log(
      `Workspace task contract OK (${workspaceCount} workspace(s) checked, ${runtimePackages.length} runtime package(s) derived).`,
    );
  } else {
    for (const error of errors) {
      console.error(`error: ${error}`);
    }
    process.exitCode = 1;
  }
}
