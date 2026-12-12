import { ApiError } from '@master-sheet/api-client';
import {
  FIELD_TYPE_CODES,
  ISSUE_CODES,
  PASSWORD_RULE_CODES,
  fieldTypeMessageKey,
  issueMessageKey,
  passwordMessageKey,
  type MessageKey,
} from '@master-sheet/contracts';
import { formatApiError, ptBR, translate } from '../pt-BR';

const ALL_SHARED_KEYS: MessageKey[] = [
  ...FIELD_TYPE_CODES.map(fieldTypeMessageKey),
  ...PASSWORD_RULE_CODES.map(passwordMessageKey),
  ...ISSUE_CODES.map(issueMessageKey),
];

describe('mobile pt-BR message catalog exhaustiveness', () => {
  it('covers every shared message key without falling back to the raw key', () => {
    for (const key of ALL_SHARED_KEYS) {
      expect(ptBR[key]).toBeTruthy();
      expect(translate(key)).toBe(ptBR[key]);
      expect(translate(key)).not.toBe(key);
    }
  });

  it('contains no missing or orphaned keys relative to @master-sheet/contracts', () => {
    expect(Object.keys(ptBR).sort()).toEqual([...ALL_SHARED_KEYS].sort());
  });

  it('formatApiError resolves password rule codes and issue codes via ptBR', () => {
    const error = new ApiError({
      status: 400,
      message: 'Bad Request',
      codes: ['MIN_LENGTH', 'LOWERCASE', 'INVALID_VALUE'],
      issues: [],
    });

    expect(formatApiError(error, 'Fallback')).toBe(
      `${ptBR['password.MIN_LENGTH']} · ${ptBR['password.LOWERCASE']} · ${ptBR['issue.INVALID_VALUE']}`,
    );
  });
});
