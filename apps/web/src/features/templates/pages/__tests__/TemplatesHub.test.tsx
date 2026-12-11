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
      remove: jest.fn(),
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

  it('isolates card stacking under z-20 filter bar, syncs tab with searchParams, and closes detail drawer on Escape', async () => {
    const { container } = render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter initialEntries={['/templates?tab=mine']}>
          <TemplatesHub />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(apiClient.templates.list).toHaveBeenCalledWith(
        expect.objectContaining({ scope: 'mine' }),
      ),
    );
    expect(await screen.findByText('D&D 5e Base')).toBeInTheDocument();

    const cardRoot = container.querySelector('.isolate');
    expect(cardRoot).not.toBeNull();

    const filterInput = screen.getByPlaceholderText('Search templates…');
    const filterBar = filterInput.closest('div.flex-col');
    expect(filterBar).toHaveClass('relative', 'z-20');

    fireEvent.click(screen.getByRole('button', { name: /Ver Detalhes/i }));
    const drawer = screen.getByRole('dialog');
    expect(drawer).toHaveClass('z-[200]');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('disables card action buttons while delete/fork/use mutations are pending and clamps page when last item on page > 1 is deleted', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    let resolveDelete!: () => void;
    (apiClient.templates.remove as jest.Mock).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    (apiClient.templates.list as jest.Mock)
      .mockResolvedValueOnce({
        data: [sampleTemplate],
        meta: { total: 13, page: 1, limit: 12, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [sampleTemplate],
        meta: { total: 13, page: 2, limit: 12, totalPages: 2 },
      })
      .mockResolvedValue({
        data: [],
        meta: { total: 12, page: 2, limit: 12, totalPages: 1 },
      });

    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter initialEntries={['/templates?tab=mine']}>
          <TemplatesHub />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('D&D 5e Base')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() =>
      expect(apiClient.templates.list).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    );

    const deleteBtn = await screen.findByRole('button', {
      name: 'Delete template',
    });
    fireEvent.click(deleteBtn);

    await waitFor(() => expect(deleteBtn).toBeDisabled());
    resolveDelete();

    await waitFor(() =>
      expect(apiClient.templates.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1 }),
      ),
    );
  });
});
