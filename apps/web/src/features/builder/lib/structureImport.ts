import {
  issue,
  type TemplateStructure,
  type ValidationIssue,
} from '@master-sheet/contracts';
import { validateTemplateStructure } from '@master-sheet/sheet-engine/validation';

export type TemplateStructureParseResult =
  | { ok: true; value: TemplateStructure }
  | { ok: false; issues: ValidationIssue[] };

/**
 * Parses a raw JSON string into a `TemplateStructure`, delegating all
 * structural validation to the shared engine so the client accepts exactly
 * what the API accepts. Rejections are surfaced as shared issue codes; the
 * caller maps each code to a locale-specific message.
 */
export function parseTemplateStructure(
  raw: string,
): TemplateStructureParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      issues: [issue('INVALID_VALUE', [], 'Invalid JSON document')],
    };
  }

  const result = validateTemplateStructure(parsed);
  return result.ok
    ? { ok: true, value: result.data }
    : { ok: false, issues: result.issues };
}
