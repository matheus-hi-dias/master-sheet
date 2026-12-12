import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  ApiError,
  DEFAULT_OFFLINE_QUEUE_STORAGE_KEY,
} from '@master-sheet/api-client';

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
  },
}));

jest.mock('../../../../lib/apiClient', () => ({
  apiClient: {
    auth: {
      login: jest.fn(),
      logout: jest.fn().mockResolvedValue(undefined),
      refresh: jest.fn().mockResolvedValue(false),
    },
    sheets: {
      detail: jest.fn(),
      update: jest.fn(),
    },
  },
  webTokenProvider: {
    subscribe: jest.fn(() => () => undefined),
    setSession: jest.fn(),
    clearSession: jest.fn(),
    refresh: jest.fn().mockResolvedValue(false),
    getAccessToken: jest.fn().mockReturnValue('token'),
    platform: 'web',
  },
}));

import { toast } from 'sonner';
import {
  WebOfflineSyncBridge,
  WebSyncStatusBanner,
} from '../../../../components/layout/WebSyncStatusBanner';
import { apiClient } from '../../../../lib/apiClient';
import { webOfflineQueue } from '../../../../lib/offlineQueue';
import { useAuthStore } from '../../../../store/useAuthStore';
import { SheetEditorPage } from '../SheetEditorPage';

const detailFixture = {
  id: '00000000-0000-4000-8000-000000000001',
  character: 'Gandalf',
  data: { str: 10 },
  computed: { str_mod: 0 },
  userId: '00000000-0000-4000-8000-000000000010',
  templateId: '00000000-0000-4000-8000-000000000020',
  template: {
    id: '00000000-0000-4000-8000-000000000020',
    name: 'D&D 5e',
    system: 'dnd5e',
    version: 1,
    structure: {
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
                {
                  id: 'str',
                  label: 'Strength',
                  type: 'number' as const,
                  min: 1,
                },
              ],
            },
          ],
        },
      ],
    },
  },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function setNavigatorOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online,
  });
}

function renderWithSyncBanner() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WebOfflineSyncBridge />
      <WebSyncStatusBanner />
      <MemoryRouter initialEntries={[`/sheets/${detailFixture.id}`]}>
        <Routes>
          <Route path="/sheets/:id" element={<SheetEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Web offline sync, retry, conflict rollback, and logout clear', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setNavigatorOnline(true);
    window.localStorage.clear();
    await webOfflineQueue.clear();
    (apiClient.sheets.detail as jest.Mock).mockResolvedValue(detailFixture);
  });

  afterEach(async () => {
    cleanup();
    setNavigatorOnline(true);
    await webOfflineQueue.clear();
    window.localStorage.clear();
  });

  it('queues edits in localStorage while offline, shows queued status + banner, and reconciles on online event', async () => {
    setNavigatorOnline(false);
    await webOfflineQueue.hydrate();

    (apiClient.sheets.update as jest.Mock).mockResolvedValue({
      ...detailFixture,
      data: { str: 16 },
    });

    renderWithSyncBanner();
    const strInput = await screen.findByLabelText(/Strength/i);
    fireEvent.change(strInput, { target: { value: '16' } });

    await waitFor(
      () =>
        expect(screen.getByTestId('save-status')).toHaveTextContent(
          'Na fila (offline)',
        ),
      { timeout: 2000 },
    );

    expect(apiClient.sheets.update).not.toHaveBeenCalled();
    expect(screen.getByTestId('web-sync-banner')).toHaveTextContent(
      'Sem conexão',
    );
    expect(screen.getByLabelText(/Strength/i)).toHaveValue(16);

    const persisted = window.localStorage.getItem(
      DEFAULT_OFFLINE_QUEUE_STORAGE_KEY,
    );
    expect(persisted).toContain('"str":16');

    await act(async () => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledWith(detailFixture.id, {
        data: { str: 16 },
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('save-status')).toHaveTextContent('Salvo'),
    );
  });

  it('immediately rolls back 409 conflict without queueing and supports manual retry on 503', async () => {
    (apiClient.sheets.update as jest.Mock).mockRejectedValueOnce(
      new ApiError({
        status: 409,
        message: 'Version conflict',
        codes: [],
        issues: [],
      }),
    );

    renderWithSyncBanner();
    const strInput = await screen.findByLabelText(/Strength/i);
    fireEvent.change(strInput, { target: { value: '18' } });

    await waitFor(() => expect(toast.error).toHaveBeenCalled(), {
      timeout: 2000,
    });
    expect(screen.getByLabelText(/Strength/i)).toHaveValue(10);
    expect(
      window.localStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).toBeNull();

    // Retryable 503 queues and allows manual retry via button.
    (apiClient.sheets.update as jest.Mock)
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          message: 'Service unavailable',
          codes: [],
          issues: [],
        }),
      )
      .mockResolvedValueOnce({
        ...detailFixture,
        data: { str: 14 },
      });

    fireEvent.change(screen.getByLabelText(/Strength/i), {
      target: { value: '14' },
    });

    await waitFor(
      () =>
        expect(screen.getByTestId('save-status')).toHaveTextContent(
          'Na fila (offline)',
        ),
      { timeout: 2000 },
    );

    const retryButtons = screen.getAllByRole('button', {
      name: /Tentar novamente/i,
    });
    fireEvent.click(retryButtons[0]);

    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledTimes(3),
    );
    await waitFor(() =>
      expect(screen.getByTestId('save-status')).toHaveTextContent('Salvo'),
    );
  });

  it('clears persisted offline queue on logout', async () => {
    setNavigatorOnline(false);
    await webOfflineQueue.hydrate();
    await webOfflineQueue.enqueueSheetUpdate(detailFixture.id, {
      data: { str: 15 },
    });

    expect(
      window.localStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).not.toBeNull();

    await useAuthStore.getState().logout();

    expect(webOfflineQueue.getSnapshot().pendingCount).toBe(0);
    expect(
      window.localStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).toBeNull();
  });
});
