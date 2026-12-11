import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_INSTRUCTION_FILES = [
  'AGENTS.md',
  'openspec/config.yaml',
  'README.md',
];
const APP_DIRECTORY = 'apps';
const PACKAGES_DIRECTORY = 'packages';
const APP_INSTRUCTION_FILE = 'AGENTS.md';

const PACKAGE_TOKEN_RE = /packages\/([A-Za-z0-9][A-Za-z0-9._-]*[A-Za-z0-9_-]|[A-Za-z0-9])/g;
const SCOPED_PACKAGE_RE = /@master-sheet\/([a-z0-9][a-z0-9._-]*[a-z0-9_-]|[a-z0-9])/g;
const PACKAGE_PATH_START_RE = /^packages\/[A-Za-z0-9][A-Za-z0-9._-]*/;
const MARKDOWN_LIST_ITEM_RE = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+/;
const PACKAGE_COLON_LIST_RE = /^packages\/\s*:\s*(.+)$/;
const PACKAGE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SUBSET_MARKER_RE = /^<!--\s*package-inventory:\s*subset\s*-->$/;
const TABLE_SEPARATOR_RE = /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?$/;

function readDirectories(directory) {
  if (!existsSync(directory)) {
    return [];
  }

  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function readScopedWorkspaceNames(root) {
  const names = new Set();

  for (const parent of [APP_DIRECTORY, PACKAGES_DIRECTORY]) {
    const parentDir = join(root, parent);
    for (const dirName of readDirectories(parentDir)) {
      const manifestPath = join(parentDir, dirName, 'package.json');
      if (!existsSync(manifestPath)) {
        continue;
      }

      try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        if (typeof manifest.name === 'string' && manifest.name.length > 0) {
          names.add(manifest.name);
        }
      } catch {
        // Invalid JSON is checked by verify-workspace.
      }
    }
  }

  return names;
}

function collectInstructionFiles(root) {
  const files = ROOT_INSTRUCTION_FILES.filter((file) =>
    existsSync(join(root, file)),
  );

  for (const app of readDirectories(join(root, APP_DIRECTORY))) {
    const file = `${APP_DIRECTORY}/${app}/${APP_INSTRUCTION_FILE}`;

    if (existsSync(join(root, file))) {
      files.push(file);
    }
  }

  return files;
}

// Strips the markdown/YAML scaffolding that precedes an entry so that a list
// item or a blockquote can be recognised by its leading token.
function contentOf(line) {
  return line
    .replace(/^\s+/, '')
    .replace(/^(?:>\s*)+/, '')
    .replace(/^(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/^`+/, '')
    .trim();
}

function readLineEntry(line) {
  const isListItem = MARKDOWN_LIST_ITEM_RE.test(line);
  const content = contentOf(line);
  const colonList = content.match(PACKAGE_COLON_LIST_RE);

  if (colonList) {
    const names = colonList[1]
      .replace(/\.\s*$/, '')
      .split(',')
      .map((name) =>
        name.trim().replace(/^`+|`+$/g, '').replace(/^packages\//, ''),
      )
      .filter((name) => PACKAGE_NAME_RE.test(name));

    return names.length > 0 ? { kind: 'list', names } : null;
  }

  if (!PACKAGE_PATH_START_RE.test(content)) {
    return null;
  }

  const names = [...content.matchAll(PACKAGE_TOKEN_RE)].map(
    (match) => match[1],
  );
  return { kind: isListItem ? 'bullet' : 'block', names };
}

function isSubsetMarkerBefore(lines, startIndex) {
  for (let i = startIndex - 1; i >= 0; i -= 1) {
    const trimmed = lines[i].trim();
    if (trimmed === '') {
      continue;
    }
    return SUBSET_MARKER_RE.test(trimmed);
  }
  return false;
}

function isTableRow(line) {
  return line.trim().startsWith('|');
}

function extractTablePackageNames(line) {
  const cells = line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|');
  const names = [];

  for (const cell of cells) {
    const normalized = cell.trim().replace(/^`+/, '');
    if (!PACKAGE_PATH_START_RE.test(normalized)) {
      continue;
    }

    for (const match of normalized.matchAll(PACKAGE_TOKEN_RE)) {
      names.push(match[1]);
    }
  }

  return names;
}

/**
 * Recognizes four inventory shapes in markdown/YAML:
 * 1. `packages/: a, b, c` colon lists (>= 1 item)
 * 2. markdown bullet/ordered lists of `packages/<name>` entries (>= 1 item)
 * 3. runs of >= 2 consecutive non-list lines beginning with `packages/<name>`
 * 4. markdown tables with >= 1 row containing `packages/<name>` tokens
 */
export function readInventories(source) {
  const lines = source.split(/\r?\n/);
  const inventories = [];

  // 1) Markdown table inventories
  const tableLineIndices = new Set();
  let index = 0;
  while (index < lines.length) {
    if (!isTableRow(lines[index])) {
      index += 1;
      continue;
    }

    const start = index;
    while (index < lines.length && isTableRow(lines[index])) {
      tableLineIndices.add(index);
      index += 1;
    }

    const tableLines = lines.slice(start, index);
    if (tableLines.length < 3 || !TABLE_SEPARATOR_RE.test(tableLines[1].trim())) {
      continue;
    }

    const names = [];
    let rowCount = 0;
    for (let r = 2; r < tableLines.length; r += 1) {
      const rowNames = extractTablePackageNames(tableLines[r]);
      if (rowNames.length > 0) {
        rowCount += 1;
        names.push(...rowNames);
      }
    }

    if (rowCount >= 1) {
      inventories.push({
        kind: 'table',
        names,
        count: rowCount,
        isSubset: isSubsetMarkerBefore(lines, start),
      });
    }
  }

  // 2) Markdown bullet lists, line-leading runs, and colon lists outside tables
  let block = null;
  let blockKind = null;
  let blockStart = -1;

  for (let i = 0; i < lines.length; i += 1) {
    if (tableLineIndices.has(i)) {
      block = null;
      blockKind = null;
      blockStart = -1;
      continue;
    }

    const entry = readLineEntry(lines[i]);
    if (!entry) {
      block = null;
      blockKind = null;
      blockStart = -1;
      continue;
    }

    if (entry.kind === 'list') {
      block = null;
      blockKind = null;
      blockStart = -1;
      inventories.push({
        kind: 'list',
        names: entry.names,
        count: entry.names.length,
        isSubset: isSubsetMarkerBefore(lines, i),
      });
      continue;
    }

    if (!block || blockKind !== entry.kind) {
      block = [];
      blockKind = entry.kind;
      blockStart = i;
      inventories.push({
        kind: entry.kind,
        names: block,
        count: 0,
        isSubset: isSubsetMarkerBefore(lines, blockStart),
      });
    }

    block.push(...entry.names);
  }

  return inventories
    .map((inventory) => ({
      kind: inventory.kind,
      names: inventory.names,
      count: inventory.count > 0 ? inventory.count : inventory.names.length,
      isSubset: inventory.isSubset,
    }))
    .filter((inventory) =>
      inventory.kind === 'block' ? inventory.count >= 2 : inventory.count >= 1,
    );
}

function describe(names) {
  return names.map((name) => `packages/${name}`).join(', ');
}

function verifyPackageMentions(
  file,
  source,
  onDiskPackages,
  onDiskScopedNames,
  addError,
) {
  let mentionsChecked = 0;
  const unknownPackagePaths = new Set();
  const unknownScopedPackages = new Set();

  for (const match of source.matchAll(PACKAGE_TOKEN_RE)) {
    const name = match[1];
    mentionsChecked += 1;
    if (!onDiskPackages.includes(name)) {
      unknownPackagePaths.add(`packages/${name}`);
    }
  }

  for (const match of source.matchAll(SCOPED_PACKAGE_RE)) {
    const scopedName = `@master-sheet/${match[1]}`;
    mentionsChecked += 1;
    if (!onDiskScopedNames.has(scopedName)) {
      unknownScopedPackages.add(scopedName);
    }
  }

  for (const unknown of [...unknownPackagePaths].sort()) {
    addError(
      `${file}: references "${unknown}", which does not exist under ${PACKAGES_DIRECTORY}/.`,
    );
  }

  for (const unknown of [...unknownScopedPackages].sort()) {
    addError(
      `${file}: references "${unknown}", which does not match any workspace package on disk.`,
    );
  }

  return mentionsChecked;
}

function verifyInventory(file, inventory, onDiskPackages, addError) {
  const listed = [...new Set(inventory.names)].sort((a, b) =>
    a.localeCompare(b),
  );
  const missing = inventory.isSubset
    ? []
    : onDiskPackages.filter((name) => !listed.includes(name));
  const unknown = listed.filter((name) => !onDiskPackages.includes(name));

  if (missing.length === 0 && unknown.length === 0) {
    return true;
  }

  const details = [];
  if (missing.length > 0) {
    details.push(`does not mention ${describe(missing)}`);
  }
  if (unknown.length > 0) {
    details.push(`mentions ${describe(unknown)}, which does not exist`);
  }

  addError(
    `${file}: package enumeration ${details.join(' and ')}. ` +
      'Name the complete set that exists on disk, mark an intentional subset with "<!-- package-inventory: subset -->", or point at "README.md § Workspace conventions".',
  );
  return false;
}

export function verifyInstructionsRoot(root) {
  const errors = [];
  const addError = (message) => {
    errors.push(message);
  };

  const packagesDirectory = join(root, PACKAGES_DIRECTORY);
  const onDiskPackages = readDirectories(packagesDirectory);
  const onDiskScopedNames = readScopedWorkspaceNames(root);

  if (existsSync(join(root, 'docs', 'superpowers'))) {
    addError(
      'docs/superpowers/ is forbidden in this repository. Keep roadmaps in docs/roadmap.md and specs/plans in OpenSpec under openspec/changes/ and openspec/specs/.',
    );
  }

  if (onDiskPackages.length === 0) {
    addError(
      `${PACKAGES_DIRECTORY}/ has no package directories to compare against.`,
    );
  }

  const files = collectInstructionFiles(root);
  let inventoriesChecked = 0;
  let mentionsChecked = 0;
  let readmeHasCompleteInventory = false;

  if (files.length === 0) {
    addError('No agent instruction files were found to scan.');
  }

  for (const file of files) {
    const source = readFileSync(join(root, file), 'utf8');
    mentionsChecked += verifyPackageMentions(
      file,
      source,
      onDiskPackages,
      onDiskScopedNames,
      addError,
    );

    for (const inventory of readInventories(source)) {
      inventoriesChecked += 1;
      const valid = verifyInventory(file, inventory, onDiskPackages, addError);
      if (file === 'README.md' && !inventory.isSubset && valid) {
        readmeHasCompleteInventory = true;
      }
    }
  }

  if (inventoriesChecked === 0) {
    addError(
      'No package inventories were checked across instruction files (expected at least the canonical map in README.md).',
    );
  }

  if (files.includes('README.md') && !readmeHasCompleteInventory) {
    addError(
      'README.md: missing a complete package inventory matching packages/ on disk.',
    );
  }

  return {
    errors,
    filesScanned: files.length,
    inventoriesChecked,
    mentionsChecked,
    readmeHasCompleteInventory,
  };
}

const isDirectExecution =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const result = verifyInstructionsRoot(root);

  if (result.errors.length === 0) {
    console.log(
      `Instruction layer OK (${result.filesScanned} file(s) scanned, ${result.inventoriesChecked} package enumeration(s) checked, ${result.mentionsChecked} mention(s) verified).`,
    );
  } else {
    for (const error of result.errors) {
      console.error(`error: ${error}`);
    }
    process.exitCode = 1;
  }
}
