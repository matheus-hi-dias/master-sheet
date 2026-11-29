import { z } from 'zod';
import { passwordMessageKey } from './messages';

export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULE_CODES = [
  'MIN_LENGTH',
  'LOWERCASE',
  'UPPERCASE',
  'DIGIT',
  'SPECIAL_CHAR',
] as const;

export type PasswordRuleCode = (typeof PASSWORD_RULE_CODES)[number];

export interface PasswordRule {
  readonly code: PasswordRuleCode;
  readonly test: (value: string) => boolean;
}

export const PASSWORD_RULES: ReadonlyArray<PasswordRule> = [
  {
    code: 'MIN_LENGTH',
    test: (value) => value.length >= PASSWORD_MIN_LENGTH,
  },
  {
    code: 'LOWERCASE',
    test: (value) => /[a-z]/.test(value),
  },
  {
    code: 'UPPERCASE',
    test: (value) => /[A-Z]/.test(value),
  },
  {
    code: 'DIGIT',
    test: (value) => /\d/.test(value),
  },
  {
    code: 'SPECIAL_CHAR',
    test: (value) => /[^A-Za-z\d]/.test(value),
  },
];

export const PASSWORD_POLICY_PATTERN =
  /^(?=[\s\S]*[a-z])(?=[\s\S]*[A-Z])(?=[\s\S]*\d)(?=[\s\S]*[^A-Za-z\d])[\s\S]{8,}$/;

export function evaluatePasswordRules(value: string): PasswordRuleCode[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(value)).map(
    (rule) => rule.code,
  );
}

export const passwordPolicySchema = z.string().superRefine((value, ctx) => {
  for (const rule of PASSWORD_RULES) {
    if (!rule.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message: passwordMessageKey(rule.code),
        params: { ruleCode: rule.code },
      });
    }
  }
});
