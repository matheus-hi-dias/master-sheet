import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../../../lib/apiClient', () => ({
  apiClient: {
    templates: {
      list: jest.fn(),
      delete: jest.fn(),
      fork: jest.fn(),
    },
    tags: {
      list: jest.fn(),
    },
    sheets: {
      create: jest.fn(),
    },
  },
}));

import { apiClient } from '../../../../lib/apiClient';
import { TemplatesHub } from '../TemplatesHub';

const sampleTemplate = {
  id: '00000000-0000-4000-8000-000000000020',
  name: 'D&D 5e Base',
  description: 'Starter rules',
  system: 'dnd5e',
  version: 1,
  isPublic: true,
  isOfficial: true,
  author: { id: '00000000-0000-4000-8000-000000000010', name: 'Master' },
  tags: [{ id: '00000000-0000-4000-8000-000000000099', name: 'dnd5e' }],
  structure: { system: 'dnd5e', version: 1, tabs: [] },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function renderHub() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TemplatesHub />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TemplatesHub', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.tags.list as jest.Mock).mockResolvedValue([
      { id: '00000000-0000-4000-8000-000000000099', name: 'dnd5e' },
    ]);
    (apiClient.templates.list as jest.Mock).mockResolvedValue({
      data: [sampleTemplate],
      meta: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });
  });

  it('renders TagAutocomplete with always-visible OR/AND toggle and no duplicate tagCloud row', async () => {
    renderHub();
    expect(await screen.findByText('D&D 5e Base')).toBeInTheDocument();

    expect(screen.queryByText(/dnd5e · 1/i)).not.toBeInTheDocument();

    const orBtn = screen.getByRole('button', { name: 'OR' });
    const andBtn = screen.getByRole('button', { name: 'AND' });
    expect(orBtn).toHaveAttribute('aria-pressed', 'true');
    expect(andBtn).toHaveAttribute('aria-pressed', 'false');

    const tagInput = screen.getByPlaceholderText('Filter by tags…');
    fireEvent.focus(tagInput);

    const suggestionChip = await screen.findByRole('button', {
      name: 'dnd5e',
    });
    fireEvent.click(suggestionChip);

    await waitFor(() =>
      expect(apiClient.templates.list).toHaveBeenCalledWith(
        expect.objectContaining({
          tags: ['dnd5e'],
          tagMode: 'or',
        }),
      ),
    );

    fireEvent.click(andBtn);
    await waitFor(() =>
      expect(apiClient.templates.list).toHaveBeenCalledWith(
        expect.objectContaining({
          tags: ['dnd5e'],
          tagMode: 'and',
        }),
      ),
    );
  });
});
