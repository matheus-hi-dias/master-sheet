import React from 'react';
import { Pressable, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import {
  ApiError,
  DEFAULT_OFFLINE_QUEUE_STORAGE_KEY,
} from '@master-sheet/api-client';

const mockRouterReplace = jest.fn();

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    auth: {
      login: jest.fn(),
      logout: jest.fn().mockResolvedValue(undefined),
    },
    sheets: {
      detail: jest.fn(),
      update: jest.fn(),
    },
    tags: {
      list: jest.fn().mockResolvedValue([]),
    },
  },
  mobileTokenProvider: {
    subscribe: jest.fn(() => () => undefined),
    refresh: jest.fn().mockResolvedValue(false),
    setSession: jest.fn().mockResolvedValue(undefined),
    clearSession: jest.fn().mockResolvedValue(undefined),
    getStoredRefreshToken: jest.fn().mockResolvedValue(null),
  },
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
  useRouter: () => ({
    back: jest.fn(),
    push: jest.fn(),
    replace: mockRouterReplace,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));

import { apiClient } from '@/lib/apiClient';
import { mobileOfflineQueue } from '@/lib/offlineQueue';
import { MobileOfflineSyncBridge } from '@/components/MobileSyncStatusBanner';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import SheetViewScreen from '@/app/sheets/[id]';

const sheetFixture = {
  id: '00000000-0000-4000-8000-000000000001',
  character: 'Gandalf',
  userId: '00000000-0000-4000-8000-000000000010',
  templateId: '00000000-0000-4000-8000-000000000020',
  data: { name: 'Gandalf' },
  computed: {},
  tags: [],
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
              fields: [{ id: 'name', label: 'Nome', type: 'text' as const }],
            },
          ],
        },
      ],
    },
  },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

let activeQueryClient: QueryClient | null = null;
let netInfoListener: ((state: NetInfoState) => void) | null = null;

function setNetInfoOnline(online: boolean) {
  const state = {
    type: online ? 'wifi' : 'none',
    isConnected: online,
    isInternetReachable: online,
    details: null,
  } as unknown as NetInfoState;
  (NetInfo.fetch as jest.Mock).mockResolvedValue(state);
  if (netInfoListener) {
    netInfoListener(state);
  }
}

function renderSheetWithSync() {
  activeQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={activeQueryClient}>
      <MobileOfflineSyncBridge />
      <SheetViewScreen />
    </QueryClientProvider>,
  );
}

describe('Mobile offline sync, AsyncStorage persistence, NetInfo reconnect, and logout clear', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    netInfoListener = null;
    (NetInfo.addEventListener as jest.Mock).mockImplementation((cb) => {
      netInfoListener = cb;
      return () => {
        netInfoListener = null;
      };
    });
    setNetInfoOnline(true);
    await AsyncStorage.clear();
    await mobileOfflineQueue.clear();
    (apiClient.sheets.detail as jest.Mock).mockResolvedValue(sheetFixture);
  });

  afterEach(async () => {
    cleanup();
    setNetInfoOnline(true);
    await mobileOfflineQueue.clear();
    await AsyncStorage.clear();
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('queues offline edits in AsyncStorage, displays offline banner, and reconciles on NetInfo reconnect', async () => {
    jest.useFakeTimers();
    setNetInfoOnline(false);
    await mobileOfflineQueue.hydrate();

    (apiClient.sheets.update as jest.Mock).mockResolvedValue({
      ...sheetFixture,
      data: { name: 'Mithrandir' },
    });

    renderSheetWithSync();
    const nameInput = await screen.findByDisplayValue('Gandalf');
    fireEvent.changeText(nameInput, 'Mithrandir');

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() => expect(screen.getByText('Modo offline')).toBeTruthy());
    expect(screen.getByText('Na fila')).toBeTruthy();
    expect(screen.getByDisplayValue('Mithrandir')).toBeTruthy();
    expect(apiClient.sheets.update).not.toHaveBeenCalled();

    const stored = await AsyncStorage.getItem(
      DEFAULT_OFFLINE_QUEUE_STORAGE_KEY,
    );
    expect(stored).toContain('Mithrandir');

    await act(async () => {
      setNetInfoOnline(true);
    });

    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledWith(sheetFixture.id, {
        data: { name: 'Mithrandir' },
      }),
    );
    await waitFor(() => expect(screen.queryByText('Na fila')).toBeNull());
  });

  it('immediately rolls back 409 conflict without queueing and supports manual retry on 503', async () => {
    jest.useFakeTimers();
    (apiClient.sheets.update as jest.Mock).mockRejectedValueOnce(
      new ApiError({
        status: 409,
        message: 'Conflito de versão',
        codes: [],
        issues: [],
      }),
    );

    renderSheetWithSync();
    const nameInput = await screen.findByDisplayValue('Gandalf');
    fireEvent.changeText(nameInput, 'Saruman');

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() =>
      expect(
        screen.getAllByText('Conflito de versão').length,
      ).toBeGreaterThanOrEqual(1),
    );
    expect(screen.getByDisplayValue('Gandalf')).toBeTruthy();
    expect(
      await AsyncStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).toBeNull();

    // Retryable 503 queues and allows manual retry via MobileSyncStatusBanner button.
    (apiClient.sheets.update as jest.Mock)
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          message: 'Servidor indisponível',
          codes: [],
          issues: [],
        }),
      )
      .mockResolvedValueOnce({
        ...sheetFixture,
        data: { name: 'Gandalf o Branco' },
      });

    fireEvent.changeText(
      screen.getByDisplayValue('Gandalf'),
      'Gandalf o Branco',
    );

    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    const retryBtn = await screen.findByRole('button', {
      name: 'Tentar novamente',
    });
    fireEvent.press(retryBtn);

    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledTimes(3),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('mobile-sync-banner')).toBeNull(),
    );
  });

  it('clears persisted offline queue and AsyncStorage on AuthContext logout', async () => {
    setNetInfoOnline(false);
    await mobileOfflineQueue.hydrate();
    await mobileOfflineQueue.enqueueSheetUpdate(sheetFixture.id, {
      data: { name: 'Offline Hero' },
    });

    expect(
      await AsyncStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).not.toBeNull();

    function LogoutTrigger() {
      const { logout } = useAuth();
      return (
        <Pressable accessibilityRole="button" onPress={() => void logout()}>
          <Text>Logout</Text>
        </Pressable>
      );
    }

    activeQueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    render(
      <QueryClientProvider client={activeQueryClient}>
        <AuthProvider>
          <LogoutTrigger />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Logout' }));
    });

    await waitFor(() =>
      expect(mobileOfflineQueue.getSnapshot().pendingCount).toBe(0),
    );
    expect(
      await AsyncStorage.getItem(DEFAULT_OFFLINE_QUEUE_STORAGE_KEY),
    ).toBeNull();
  });
});
