import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const ROOT_INSTRUCTION_FILES = ['AGENTS.md', 'openspec/config.yaml'];
const APP_DIRECTORY = 'apps';
const PACKAGES_DIRECTORY = 'packages';
const APP_INSTRUCTION_FILE = 'AGENTS.md';

const PACKAGE_TOKEN_RE = /packages\/([A-Za-z0-9._-]+)/g;
const PACKAGE_PATH_START_RE = /^packages\/[A-Za-z0-9._-]+/;
const PACKAGE_COLON_LIST_RE = /^packages\/\s*:\s*(.+)$/;
const PACKAGE_NAME_RE = /^[A-Za-z0-9._-]+$/;

function addError(message) {
  errors.push(message);
}

function readDirectories(directory) {
  if (!existsSync(directory)) {
    return [];
  }

  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function collectInstructionFiles() {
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
// item, a blockquote, or a table row can be recognised by its leading token.
function contentOf(line) {
  return line
    .replace(/^\s+/, '')
    .replace(/^(?:>\s*)+/, '')
    .replace(/^(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/^\|\s*/, '')
    .replace(/^`+/, '')
    .trim();
}

function readEntry(line) {
  const content = contentOf(line);
  const colonList = content.match(PACKAGE_COLON_LIST_RE);

  if (colonList) {
    const names = colonList[1]
      .replace(/\.\s*$/, '')
      .split(',')
      .map((name) => name.trim().replace(/^`+|`+$/g, '').replace(/^packages\//, ''))
      .filter((name) => PACKAGE_NAME_RE.test(name));

    return names.length > 0 ? { kind: 'list', names } : null;
  }

  if (!PACKAGE_PATH_START_RE.test(content)) {
    return null;
  }

  const names = [...content.matchAll(PACKAGE_TOKEN_RE)].map((match) => match[1]);
  return { kind: 'entry', names };
}

// A single `packages/<name>` mention inside a sentence is a reference, not an
// inventory. An inventory is a run of at least two consecutive entries that each
// begin with a package path, or one `packages/: a, b, c` list.
function readInventories(source) {
  const inventories = [];
  let block = null;

  for (const line of source.split(/\r?\n/)) {
    const entry = readEntry(line);

    if (!entry) {
      block = null;
      continue;
    }

    if (entry.kind === 'list') {
      block = null;
      inventories.push({ names: entry.names, count: entry.names.length });
      continue;
    }

    if (!block) {
      block = [];
      inventories.push({ names: block, count: 0 });
    }

    block.push(...entry.names);
  }

  return inventories
    .map((inventory) => ({
      names: inventory.names,
      count: inventory.names.length,
    }))
    .filter((inventory) => inventory.count >= 2);
}

function describe(names) {
  return names.map((name) => `packages/${name}`).join(', ');
}

function verifyInventory(file, names, onDisk) {
  const listed = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  const missing = onDisk.filter((name) => !listed.includes(name));
  const unknown = listed.filter((name) => !onDisk.includes(name));

  if (missing.length === 0 && unknown.length === 0) {
    return;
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
      'Name the complete set that exists on disk, or point at "README.md § Workspace conventions" instead of restating the list.',
  );
}

const packagesDirectory = join(root, PACKAGES_DIRECTORY);
const onDisk = readDirectories(packagesDirectory);

if (onDisk.length === 0) {
  addError(`${PACKAGES_DIRECTORY}/ has no package directories to compare against.`);
}

const files = collectInstructionFiles();
let checked = 0;

if (files.length === 0) {
  addError('No agent instruction files were found to scan.');
}

for (const file of files) {
  const source = readFileSync(join(root, file), 'utf8');

  for (const inventory of readInventories(source)) {
    checked += 1;
    verifyInventory(file, inventory.names, onDisk);
  }
}

if (errors.length === 0) {
  console.log(
    `Instruction layer OK (${files.length} file(s) scanned, ${checked} package enumeration(s) checked).`,
  );
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`error: ${error}`);
  }

  process.exitCode = 1;
}
