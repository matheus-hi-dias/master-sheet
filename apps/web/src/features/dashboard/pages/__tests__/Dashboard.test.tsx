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
    sheets: {
      list: jest.fn(),
      create: jest.fn(),
      remove: jest.fn(),
    },
    tags: {
      list: jest.fn(),
    },
  },
}));

import { toast } from 'sonner';
import { apiClient } from '../../../../lib/apiClient';
import { FichasPage } from '../Dashboard';

const sampleSheet = {
  id: '00000000-0000-4000-8000-000000000001',
  character: 'Aragorn',
  data: { str: 16 },
  userId: '00000000-0000-4000-8000-000000000010',
  templateId: '00000000-0000-4000-8000-000000000020',
  template: {
    id: '00000000-0000-4000-8000-000000000020',
    name: 'D&D 5e',
    system: 'dnd5e',
  },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FichasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FichasPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.tags.list as jest.Mock).mockResolvedValue([]);
    (apiClient.sheets.list as jest.Mock).mockResolvedValue({
      data: [sampleSheet],
      meta: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });
  });

  it('lists sheets and duplicates a sheet on click', async () => {
    (apiClient.sheets.create as jest.Mock).mockResolvedValue({
      ...sampleSheet,
      id: '00000000-0000-4000-8000-000000000002',
      character: 'Aragorn (Cópia)',
    });

    renderDashboard();
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Duplicar Aragorn' }));
    await waitFor(() =>
      expect(apiClient.sheets.create).toHaveBeenCalledWith({
        templateId: sampleSheet.templateId,
        character: 'Aragorn (Cópia)',
        data: sampleSheet.data,
      }),
    );
  });

  it('debounces search input and queries sheets with search filter', async () => {
    renderDashboard();
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Buscar ficha por nome...'), {
      target: { value: 'Legolas' },
    });

    await waitFor(
      () =>
        expect(apiClient.sheets.list).toHaveBeenCalledWith({
          search: 'Legolas',
          page: 1,
          limit: 12,
        }),
      { timeout: 1500 },
    );
  });

  it('renders pagination controls and advances page', async () => {
    (apiClient.sheets.list as jest.Mock).mockResolvedValue({
      data: [sampleSheet],
      meta: { total: 24, page: 1, limit: 12, totalPages: 2 },
    });

    renderDashboard();
    expect(await screen.findByText('Página 1 de 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() =>
      expect(apiClient.sheets.list).toHaveBeenCalledWith({
        search: undefined,
        page: 2,
        limit: 12,
      }),
    );
  });

  it('renders error and empty states cleanly', async () => {
    (apiClient.sheets.list as jest.Mock).mockRejectedValueOnce(
      new Error('Server down'),
    );
    renderDashboard();
    expect(
      await screen.findByText('Erro ao carregar fichas'),
    ).toBeInTheDocument();

    (apiClient.sheets.list as jest.Mock).mockResolvedValueOnce({
      data: [],
      meta: { total: 0, page: 1, limit: 12, totalPages: 1 },
    });
    renderDashboard();
    expect(
      await screen.findByText('Nenhuma ficha encontrada'),
    ).toBeInTheDocument();
  });

  it('filters by tags and toggles OU/E match mode', async () => {
    (apiClient.tags.list as jest.Mock).mockResolvedValue([
      { id: '00000000-0000-4000-8000-000000000099', name: 'boss' },
    ]);

    renderDashboard();
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();

    const tagInput = screen.getByPlaceholderText('Filtrar por tags...');
    fireEvent.focus(tagInput);

    const bossChip = await screen.findByText('boss');
    fireEvent.click(bossChip);

    await waitFor(() =>
      expect(apiClient.sheets.list).toHaveBeenCalledWith({
        search: undefined,
        tags: ['boss'],
        tagMode: 'or',
        page: 1,
        limit: 12,
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'E' }));
    await waitFor(() =>
      expect(apiClient.sheets.list).toHaveBeenCalledWith({
        search: undefined,
        tags: ['boss'],
        tagMode: 'and',
        page: 1,
        limit: 12,
      }),
    );
  });

  it('optimistically removes a sheet and rolls back if delete fails', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    (apiClient.sheets.remove as jest.Mock).mockRejectedValue(
      new Error('Network error'),
    );

    renderDashboard();
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Aragorn' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();
  });
});
