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
    (apiClient.sheets.list as jest.Mock).mockResolvedValue({
      data: [sampleSheet],
      meta: { total: 1, page: 1, limit: 12, totalPages: 1 },
    });
  });

  it('lists sheets and duplicates a sheet on click', async () => {
    (apiClient.sheets.create as jest.Mock).mockResolvedValue({
      ...sampleSheet,
      id: '00000000-0000-4000-8000-000000000002',
      character: 'Aragorn (Copy)',
    });

    renderDashboard();
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Aragorn' }));
    await waitFor(() =>
      expect(apiClient.sheets.create).toHaveBeenCalledWith({
        templateId: sampleSheet.templateId,
        character: 'Aragorn (Copy)',
        data: sampleSheet.data,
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete Aragorn' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(await screen.findByText('Aragorn')).toBeInTheDocument();
  });
});
