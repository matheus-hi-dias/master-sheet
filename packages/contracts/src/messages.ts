import type { IssueCode } from './issues';
import type { PasswordRuleCode } from './password';
import type { FieldType } from './template';

export type FieldTypeMessageKey = `fieldType.${FieldType}`;
export type PasswordMessageKey = `password.${PasswordRuleCode}`;
export type IssueMessageKey = `issue.${IssueCode}`;
export type MessageKey =
  | FieldTypeMessageKey
  | PasswordMessageKey
  | IssueMessageKey;

export function fieldTypeMessageKey(code: FieldType): FieldTypeMessageKey {
  return `fieldType.${code}`;
}

export function passwordMessageKey(code: PasswordRuleCode): PasswordMessageKey {
  return `password.${code}`;
}

export function issueMessageKey(code: IssueCode): IssueMessageKey {
  return `issue.${code}`;
}
