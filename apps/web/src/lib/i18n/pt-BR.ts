import { createApiErrorFormatter } from '@master-sheet/api-client';
import type { MessageKey } from '@master-sheet/contracts';

export const ptBR: Record<MessageKey, string> = {
  'fieldType.number': 'Número',
  'fieldType.text': 'Texto',
  'fieldType.textarea': 'Texto longo',
  'fieldType.dots': 'Pontos',
  'fieldType.select': 'Seleção',
  'fieldType.checkbox': 'Caixa',
  'fieldType.formula': 'Fórmula',
  'fieldType.repeater': 'Repetidor',

  'password.MIN_LENGTH': 'A senha deve ter no mínimo 8 caracteres',
  'password.LOWERCASE': 'A senha deve conter ao menos uma letra minúscula',
  'password.UPPERCASE': 'A senha deve conter ao menos uma letra maiúscula',
  'password.DIGIT': 'A senha deve conter ao menos um número',
  'password.SPECIAL_CHAR': 'A senha deve conter ao menos um caractere especial',

  'issue.INVALID_TYPE': 'Tipo de dado inválido.',
  'issue.INVALID_VALUE': 'Valor inválido.',
  'issue.UNKNOWN_PROPERTY': 'Propriedade não reconhecida.',
  'issue.DUPLICATE_FIELD_ID': 'Já existe outro campo com este identificador.',
  'issue.REPEATER_DEPTH_EXCEEDED':
    'A profundidade máxima de repetidores foi excedida.',
  'issue.FORMULA_EMPTY': 'A expressão da fórmula está vazia.',
  'issue.FORMULA_TOO_LONG': 'A expressão da fórmula excede o limite permitido.',
  'issue.FORMULA_SYNTAX': 'A fórmula possui um erro de sintaxe.',
  'issue.FORMULA_UNKNOWN_FUNCTION': 'A fórmula usa uma função desconhecida.',
  'issue.FORMULA_UNDECLARED_DEPENDENCY':
    'A fórmula referencia uma dependência não declarada.',
  'issue.FORMULA_MISSING_DEPENDENCY':
    'A fórmula referencia um campo que não existe.',
  'issue.FORMULA_NON_NUMERIC_DEPENDENCY':
    'A fórmula depende de um campo não numérico.',
  'issue.FORMULA_DEPENDENCY_ON_FORMULA':
    'Uma fórmula não pode depender de outra fórmula.',
  'issue.FORMULA_CYCLE': 'Há uma dependência circular entre fórmulas.',
  'issue.SHEET_INVALID_PAYLOAD': 'Os dados da ficha estão em formato inválido.',
  'issue.SHEET_FIELD_TYPE_MISMATCH':
    'O valor informado não corresponde ao tipo do campo.',
  'issue.SHEET_VALUE_RANGE': 'O valor está fora do intervalo permitido.',
  'issue.SHEET_VALUE_NOT_IN_OPTIONS':
    'O valor selecionado não pertence às opções válidas.',
  'issue.SHEET_VALUE_TOO_LONG': 'O texto excede o tamanho máximo permitido.',
  'issue.SHEET_MAX_DOTS_EXCEEDED':
    'A quantidade de pontos excede o máximo configurado.',
};

const catalog: Record<string, string> = ptBR;

export function translate(key: string): string {
  return catalog[key] ?? key;
}

export const formatApiError = createApiErrorFormatter(translate);
