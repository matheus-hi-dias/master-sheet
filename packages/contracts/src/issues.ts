import { z } from 'zod';

export const ISSUE_CODES = [
  'INVALID_TYPE',
  'INVALID_VALUE',
  'UNKNOWN_PROPERTY',
  'DUPLICATE_FIELD_ID',
  'REPEATER_DEPTH_EXCEEDED',
  'FORMULA_EMPTY',
  'FORMULA_TOO_LONG',
  'FORMULA_SYNTAX',
  'FORMULA_UNKNOWN_FUNCTION',
  'FORMULA_UNDECLARED_DEPENDENCY',
  'FORMULA_MISSING_DEPENDENCY',
  'FORMULA_NON_NUMERIC_DEPENDENCY',
  'FORMULA_DEPENDENCY_ON_FORMULA',
  'FORMULA_CYCLE',
  'SHEET_INVALID_PAYLOAD',
  'SHEET_FIELD_TYPE_MISMATCH',
  'SHEET_VALUE_RANGE',
  'SHEET_VALUE_NOT_IN_OPTIONS',
  'SHEET_VALUE_TOO_LONG',
  'SHEET_MAX_DOTS_EXCEEDED',
] as const;

export type IssueCode = (typeof ISSUE_CODES)[number];

export const issueCodeSchema = z.enum(ISSUE_CODES);

export interface ValidationIssue {
  code: IssueCode;
  path: Array<string | number>;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; issues: ValidationIssue[] };

/**
 * Formats an issue path for display: `['tabs', 0, 'sections', 1, 'id']`
 * becomes `tabs[0].sections[1].id`. An empty path yields `''`.
 */
export function formatIssuePath(path: ReadonlyArray<string | number>): string {
  let result = '';
  for (const segment of path) {
    if (typeof segment === 'number') {
      result += `[${segment}]`;
    } else {
      result += result.length === 0 ? segment : `.${segment}`;
    }
  }
  return result;
}

export function issue(
  code: IssueCode,
  path: Array<string | number>,
  message: string,
): ValidationIssue {
  return { code, path, message };
}
