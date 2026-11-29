import { render } from '@testing-library/react-native';
import {
  FIELD_TYPE_CODES,
  type FieldDefinition,
  type FieldType,
} from '@master-sheet/contracts';
import { FieldInput } from '../FieldInput';

const FIELD_FIXTURES: Record<FieldType, FieldDefinition> = {
  number: {
    id: 'str',
    label: 'Strength',
    type: 'number',
    min: 1,
    max: 30,
    step: 1,
  },
  text: {
    id: 'name',
    label: 'Character Name',
    type: 'text',
    placeholder: 'Aragorn',
  },
  textarea: {
    id: 'notes',
    label: 'Backstory',
    type: 'textarea',
    placeholder: 'History...',
  },
  dots: {
    id: 'brawl',
    label: 'Brawl',
    type: 'dots',
    maxDots: 5,
  },
  select: {
    id: 'class',
    label: 'Class',
    type: 'select',
    options: [{ label: 'Fighter', value: 'fighter' }],
  },
  checkbox: {
    id: 'inspired',
    label: 'Inspired',
    type: 'checkbox',
  },
  formula: {
    id: 'str_mod',
    label: 'Strength Mod',
    type: 'formula',
    expression: 'floor((str - 10) / 2)',
    dependencies: ['str'],
  },
  repeater: {
    id: 'attacks',
    label: 'Attacks',
    type: 'repeater',
    itemSchema: [{ id: 'weapon', label: 'Weapon', type: 'text' }],
  },
};

const INITIAL_VALUES: Record<FieldType, unknown> = {
  number: 14,
  text: 'Hero',
  textarea: '',
  dots: 2,
  select: 'fighter',
  checkbox: true,
  formula: 2,
  repeater: [{ weapon: 'Longsword' }],
};

describe('mobile FieldInput coverage across FIELD_TYPE_CODES', () => {
  it.each(FIELD_TYPE_CODES)(
    'renders field type "%s" without throwing',
    (code) => {
      const fixture = FIELD_FIXTURES[code];
      const { toJSON } = render(
        <FieldInput
          field={fixture}
          value={INITIAL_VALUES[code]}
          context={{ str: 14 }}
          onChange={jest.fn()}
        />,
      );

      expect(toJSON()).not.toBeNull();
    },
  );
});
