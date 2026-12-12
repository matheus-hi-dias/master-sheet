import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../../../lib/apiClient', () => ({
  apiClient: {
    tags: {
      list: jest.fn().mockResolvedValue([]),
    },
  },
}));

import { useBuilder } from '../../hooks/useBuilder';
import { BuilderHeader } from '../BuilderHeader';

function BuilderHeaderHarness({ onUpdateMeta }: { onUpdateMeta: jest.Mock }) {
  const builder = useBuilder();
  return (
    <BuilderHeader
      builder={{
        ...builder,
        updateMeta: (key, value) => {
          onUpdateMeta(key, value);
          builder.updateMeta(key, value);
        },
      }}
      isSaving={false}
      editMode={false}
      errors={[]}
      onImport={jest.fn()}
      onExport={jest.fn()}
      onSave={jest.fn()}
    />
  );
}

function renderHeader(onUpdateMeta = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BuilderHeaderHarness onUpdateMeta={onUpdateMeta} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('BuilderHeader', () => {
  it('defaults template visibility to private and toggles Make public switch', () => {
    const onUpdateMeta = jest.fn();
    renderHeader(onUpdateMeta);

    const visibilitySwitch = screen.getByRole('switch', {
      name: /Make public/i,
    });
    expect(visibilitySwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(visibilitySwitch);
    expect(onUpdateMeta).toHaveBeenCalledWith('isPublic', true);
    expect(visibilitySwitch).toHaveAttribute('aria-checked', 'true');
  });

  it('does not clip tag dropdown with overflow-hidden and isolates above canvas with z-20', () => {
    const { container } = renderHeader();
    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header).not.toHaveClass('overflow-hidden');
    expect(header).toHaveClass('relative', 'z-20');
  });
});
