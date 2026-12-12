import { fieldTypeMessageKey, type FieldTypeMessageKey } from './messages';
import { SUPPORTED_FIELD_TYPES, type FieldType } from './template';

export const NUMERIC_FIELD_TYPES: readonly FieldType[] = [
  'number',
  'dots',
  'checkbox',
] as const;

export const FIELD_TYPE_CODES: readonly FieldType[] = [
  ...SUPPORTED_FIELD_TYPES,
];

export const FIELD_TYPE_MESSAGE_KEYS: Record<FieldType, FieldTypeMessageKey> =
  Object.fromEntries(
    SUPPORTED_FIELD_TYPES.map((code) => [code, fieldTypeMessageKey(code)]),
  ) as Record<FieldType, FieldTypeMessageKey>;
