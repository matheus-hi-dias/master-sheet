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

  it('closes on Escape and keeps footer accessible via flex scroll layout', () => {
    const onClose = jest.fn();
    render(
      <JsonModal
        mode="export"
        structure={emptyStructure}
        onClose={onClose}
        onImport={jest.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const card = dialog.firstElementChild as HTMLElement;
    expect(card).toHaveClass('max-h-[90vh]', 'flex', 'flex-col');
    expect(card.querySelector('.overflow-y-auto')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
