import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import {
  FIELD_TYPE_CODES,
  type FieldDefinition,
  type FieldType,
} from '@master-sheet/contracts';
import type { SheetFormValues } from '../../types/sheet.types';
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

function FieldInputHarness({ field }: { field: FieldDefinition }) {
  const form = useForm<SheetFormValues>({
    defaultValues: {
      str: 14,
      name: 'Hero',
      notes: '',
      brawl: 2,
      class: 'fighter',
      inspired: true,
      str_mod: 2,
      attacks: [{ weapon: 'Longsword' }],
    },
  });

  return <FieldInput field={field} form={form} />;
}

describe('web FieldInput coverage across FIELD_TYPE_CODES', () => {
  it.each(FIELD_TYPE_CODES)(
    'renders field type "%s" without throwing',
    (code) => {
      const fixture = FIELD_FIXTURES[code];
      const { container } = render(<FieldInputHarness field={fixture} />);

      expect(screen.getByText(fixture.label)).toBeInTheDocument();
      const labelElement = container.querySelector('label');
      expect(labelElement).not.toBeNull();
      expect(labelElement!.children.length).toBeGreaterThanOrEqual(2);
    },
  );
});
