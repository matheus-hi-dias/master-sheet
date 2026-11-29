import { fireEvent, render, screen } from '@testing-library/react';
import type { TemplateStructure } from '@master-sheet/contracts';
import { ptBR } from '../../../../lib/i18n/pt-BR';
import { JsonModal } from '../JsonModal';

const emptyStructure: TemplateStructure = {
  system: 'custom',
  version: 1,
  tabs: [],
};

describe('JsonModal import error formatting', () => {
  it('renders translated message without a path prefix on invalid JSON', () => {
    render(
      <JsonModal
        mode="import"
        structure={emptyStructure}
        onClose={jest.fn()}
        onImport={jest.fn()}
      />,
    );

    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, { target: { value: '{not valid json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Validate & import' }));

    expect(screen.getByText(ptBR['issue.INVALID_VALUE'])).toBeInTheDocument();
  });

  it('prefixes structural validation errors with the formatted issue path', () => {
    const invalidStructure = {
      system: 'dnd5e',
      version: 1,
      tabs: [
        {
          id: 'main',
          label: 'Main',
          sections: [
            {
              id: 'core',
              title: 'Core',
              fields: [
                { id: 'str', label: 'Strength', type: 'number' },
                { id: 'str', label: 'Duplicate', type: 'number' },
              ],
            },
          ],
        },
      ],
    };

    render(
      <JsonModal
        mode="import"
        structure={emptyStructure}
        onClose={jest.fn()}
        onImport={jest.fn()}
      />,
    );

    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, {
      target: { value: JSON.stringify(invalidStructure) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validate & import' }));

    expect(
      screen.getByText(
        `tabs[0].sections[0].fields[1]: ${ptBR['issue.DUPLICATE_FIELD_ID']}`,
      ),
    ).toBeInTheDocument();
  });
});
