import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import {
  FIELD_TYPE_CODES,
  type FieldDefinition,
  type FieldType,
} from '@master-sheet/contracts';
import type { SheetFormValues } from '../../types/sheet.types';
import { DynamicFormMapper } from '../DynamicFormMapper';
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
      const fieldWrapper = container.firstElementChild?.firstElementChild;
      expect(fieldWrapper).not.toBeNull();
      if (code === 'dots' || code === 'repeater' || code === 'formula') {
        expect(fieldWrapper!.tagName).toBe('DIV');
        expect(fieldWrapper).toHaveAttribute('role', 'group');
      } else {
        expect(fieldWrapper!.tagName).toBe('LABEL');
      }
      expect(fieldWrapper!.children.length).toBeGreaterThanOrEqual(2);
    },
  );

  it('does not toggle dots or remove repeater items when clicking the field label', () => {
    const { rerender } = render(
      <FieldInputHarness field={FIELD_FIXTURES.repeater} />,
    );
    expect(
      screen.getByRole('button', { name: 'Remove item 1' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Attacks'));
    expect(
      screen.getByRole('button', { name: 'Remove item 1' }),
    ).toBeInTheDocument();

    rerender(<FieldInputHarness field={FIELD_FIXTURES.dots} />);
    expect(screen.getByText('2/5')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Brawl'));
    expect(screen.getByText('2/5')).toBeInTheDocument();
  });

  it('renders an empty repeater without phantom rows or infinite re-render loop', () => {
    const onChange = jest.fn();
    render(
      <DynamicFormMapper
        structure={{
          system: 'dnd5e',
          version: 1,
          tabs: [
            {
              id: 'main',
              label: 'Main',
              sections: [
                {
                  id: 'gear',
                  title: 'Gear',
                  fields: [
                    {
                      id: 'attacks',
                      label: 'Attacks',
                      type: 'repeater',
                      itemSchema: [
                        { id: 'weapon', label: 'Weapon', type: 'text' },
                        { id: 'bonus', label: 'Bonus', type: 'number' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }}
        initialValues={{ attacks: [] }}
        onChange={onChange}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Remove item 1' }),
    ).not.toBeInTheDocument();
    expect(onChange.mock.calls.length).toBeLessThan(5);

    fireEvent.click(screen.getByRole('button', { name: /Add item/i }));
    expect(
      screen.getByRole('button', { name: 'Remove item 1' }),
    ).toBeInTheDocument();

    const bonusInput = screen.getByLabelText('Bonus');
    fireEvent.change(bonusInput, { target: { value: '' } });
    expect(bonusInput).toHaveValue(null);
    fireEvent.change(bonusInput, { target: { value: '-5' } });
    expect(bonusInput).toHaveValue(-5);
  });
});
