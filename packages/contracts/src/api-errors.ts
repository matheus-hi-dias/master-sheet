import { z } from 'zod';
import { ISSUE_CODES, type IssueCode } from './issues';
import {
  issueMessageKey,
  passwordMessageKey,
  type IssueMessageKey,
  type PasswordMessageKey,
} from './messages';
import { PASSWORD_RULE_CODES, type PasswordRuleCode } from './password';

/**
 * Every code that may appear in `issues[].code` of an API error response:
 * the shared validation issue codes plus the shared password-rule codes.
 */
export const API_ERROR_CODES = [
  ...ISSUE_CODES,
  ...PASSWORD_RULE_CODES,
] as const;

export type ApiErrorCode = IssueCode | PasswordRuleCode;

export const apiErrorCodeSchema = z.enum(API_ERROR_CODES);

/** Code used for any constraint that has no dedicated shared code. */
export const FALLBACK_API_ERROR_CODE = 'INVALID_VALUE' satisfies IssueCode;

export interface ApiValidationIssue {
  code: ApiErrorCode;
  path: Array<string | number>;
  message: string;
}

export const apiValidationIssueSchema = z.object({
  code: apiErrorCodeSchema,
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
});

const ISSUE_CODE_SET: ReadonlySet<string> = new Set(ISSUE_CODES);
const PASSWORD_RULE_CODE_SET: ReadonlySet<string> = new Set(
  PASSWORD_RULE_CODES,
);

export function isIssueCode(value: string): value is IssueCode {
  return ISSUE_CODE_SET.has(value);
}

export function isPasswordRuleCode(value: string): value is PasswordRuleCode {
  return PASSWORD_RULE_CODE_SET.has(value);
}

export function isApiErrorCode(value: string): value is ApiErrorCode {
  return isIssueCode(value) || isPasswordRuleCode(value);
}

/** Narrows any wire code to the shared set, reporting unknown codes as `INVALID_VALUE`. */
export function toApiErrorCode(value: string): ApiErrorCode {
  return isApiErrorCode(value) ? value : FALLBACK_API_ERROR_CODE;
}

export function apiErrorMessageKey(
  code: ApiErrorCode,
): IssueMessageKey | PasswordMessageKey {
  return isPasswordRuleCode(code)
    ? passwordMessageKey(code)
    : issueMessageKey(code);
}
