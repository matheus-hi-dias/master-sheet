import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PASSWORD_POLICY_PATTERN,
  PASSWORD_RULES,
  PASSWORD_RULE_CODES,
  evaluatePasswordRules,
  passwordMessageKey,
  passwordPolicySchema,
  type PasswordRuleCode,
} from '../src/index';

const VALID_CORPUS = [
  'Password1!',
  'Abcdef1@',
  'M4ster$heet',
  'Str0ng#Passw0rd',
  'aB3$efgh',
  'Zz9_zzzz',
  '1aA!aaaa',
  'Aa1!\n5678',
];

const INVALID_CORPUS: Array<{
  value: string;
  expectedCodes: PasswordRuleCode[];
}> = [
  {
    value: '',
    expectedCodes: [
      'MIN_LENGTH',
      'LOWERCASE',
      'UPPERCASE',
      'DIGIT',
      'SPECIAL_CHAR',
    ],
  },
  {
    value: 'Ab1!',
    expectedCodes: ['MIN_LENGTH'],
  },
  {
    value: 'Abcdef1',
    expectedCodes: ['MIN_LENGTH', 'SPECIAL_CHAR'],
  },
  {
    value: 'ABCDEF1!',
    expectedCodes: ['LOWERCASE'],
  },
  {
    value: 'abcdef1!',
    expectedCodes: ['UPPERCASE'],
  },
  {
    value: 'Abcdefg!',
    expectedCodes: ['DIGIT'],
  },
  {
    value: 'Abcdefg1',
    expectedCodes: ['SPECIAL_CHAR'],
  },
  {
    value: 'password',
    expectedCodes: ['UPPERCASE', 'DIGIT', 'SPECIAL_CHAR'],
  },
  {
    value: '12345678',
    expectedCodes: ['LOWERCASE', 'UPPERCASE', 'SPECIAL_CHAR'],
  },
];

test('PASSWORD_RULES covers PASSWORD_RULE_CODES exhaustively', () => {
  assert.deepEqual(
    PASSWORD_RULES.map((rule) => rule.code),
    [...PASSWORD_RULE_CODES],
  );
});

test('PASSWORD_POLICY_PATTERN and passwordPolicySchema agree across valid corpus', () => {
  for (const password of VALID_CORPUS) {
    assert.equal(
      PASSWORD_POLICY_PATTERN.test(password),
      true,
      `Expected pattern to accept "${password}"`,
    );
    assert.deepEqual(evaluatePasswordRules(password), []);
    assert.equal(passwordPolicySchema.safeParse(password).success, true);
  }
});

test('PASSWORD_POLICY_PATTERN and passwordPolicySchema agree across invalid corpus', () => {
  for (const { value, expectedCodes } of INVALID_CORPUS) {
    assert.equal(
      PASSWORD_POLICY_PATTERN.test(value),
      false,
      `Expected pattern to reject "${value}"`,
    );
    assert.deepEqual(evaluatePasswordRules(value), expectedCodes);

    const parsed = passwordPolicySchema.safeParse(value);
    assert.equal(parsed.success, false);
    if (!parsed.success) {
      assert.deepEqual(
        parsed.error.issues.map((issue) => issue.message),
        expectedCodes.map((code) => passwordMessageKey(code)),
      );
    }
  }
});
