import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_SYSTEMS,
  collectTopLevelFields,
  structureDefaultValues,
  templateStructureSchema,
} from '@master-sheet/contracts';
import { computeStructureFormulas } from '../src/formula';
import {
  validateSheetData,
  validateTemplateStructure,
} from '../src/validation';

function findPublicTemplatesDir(): string {
  let dir = __dirname;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(dir, 'public', 'templates');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `Could not locate public/templates starting from ${__dirname}`,
  );
}

test('all public/templates JSON files satisfy TemplateStructure, default SheetData validation, and finite formulas', () => {
  const templatesDir = findPublicTemplatesDir();
  const files = fs
    .readdirSync(templatesDir)
    .filter((file) => file.endsWith('.json'))
    .sort();

  assert.ok(files.length >= 4, 'Expected at least 4 official template JSONs');

  const discoveredSystems = new Set<string>();

  for (const file of files) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(templatesDir, file), 'utf8'),
    ) as unknown;

    const schemaResult = templateStructureSchema.safeParse(raw);
    assert.equal(
      schemaResult.success,
      true,
      `Schema failed for ${file}: ${schemaResult.success ? '' : JSON.stringify(schemaResult.error.issues)}`,
    );

    const validation = validateTemplateStructure(raw);
    assert.equal(
      validation.ok,
      true,
      `Structure validation failed for ${file}: ${validation.ok ? '' : JSON.stringify(validation.issues)}`,
    );
    if (!validation.ok) continue;

    discoveredSystems.add(validation.data.system);

    const defaults = structureDefaultValues(validation.data);
    const dataValidation = validateSheetData(validation.data, defaults);
    assert.equal(
      dataValidation.ok,
      true,
      `Default SheetData failed for ${file}: ${dataValidation.ok ? '' : JSON.stringify(dataValidation.issues)}`,
    );

    const computed = computeStructureFormulas(validation.data, defaults);
    for (const field of collectTopLevelFields(validation.data)) {
      if (field.type !== 'formula') continue;
      assert.equal(
        typeof computed[field.id] === 'number' &&
          Number.isFinite(computed[field.id]),
        true,
        `Top-level formula "${field.id}" in ${file} did not evaluate to a finite number on defaults (got ${String(computed[field.id])})`,
      );
    }
  }

  for (const system of DEFAULT_SYSTEMS) {
    if (system === 'custom') continue;
    assert.equal(
      discoveredSystems.has(system),
      true,
      `Missing official template JSON in public/templates/ for DEFAULT_SYSTEMS entry "${system}"`,
    );
  }
});
