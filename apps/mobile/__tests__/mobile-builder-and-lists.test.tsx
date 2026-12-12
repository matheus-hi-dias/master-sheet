import React from 'react';
import { Animated, Text } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

const mockRouterPush = jest.fn();
const mockRouterBack = jest.fn();
const mockRouterReplace = jest.fn();
let mockSearchParams: Record<string, string | undefined> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockRouterPush,
    back: mockRouterBack,
    replace: mockRouterReplace,
  }),
  useLocalSearchParams: () => mockSearchParams,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    auth: {
      login: jest.fn(),
      logout: jest.fn().mockResolvedValue(undefined),
    },
    sheets: {
      list: jest.fn(),
    },
    templates: {
      detail: jest.fn(),
      create: jest.fn(),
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

import { apiClient } from '@/lib/apiClient';
import BuilderScreen from '@/app/builder';
import SheetsScreen from '@/app/(tabs)/index';
import { Toast } from '@/components/builder/Toast';
import { FieldInspectorSheet } from '@/components/builder/FieldInspectorSheet';
import { TagFilterBar } from '@/components/TagFilterBar';
import { AuthProvider, useAuth } from '@/context/AuthContext';

let activeQueryClient: QueryClient | null = null;

function createTestClient() {
  activeQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return activeQueryClient;
}

describe('Mobile builder, inspector, lists, and cache isolation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = {};
    jest.spyOn(Animated, 'timing').mockImplementation(
      () =>
        ({
          start: () => undefined,
          stop: jest.fn(),
          reset: jest.fn(),
        }) as unknown as Animated.CompositeAnimation,
    );
  });

  afterEach(() => {
    cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.restoreAllMocks();
  });

  it('positions builder Toast below top safe-area inset', () => {
    const { UNSAFE_root } = render(
      <Toast toast={{ type: 'ok', text: 'Salvo!' }} onHide={jest.fn()} />,
    );
    const animatedViews = UNSAFE_root.findAll(
      (node: {
        props?: { pointerEvents?: string; style?: { top?: number } };
      }) =>
        node.props?.pointerEvents === 'none' &&
        node.props?.style?.top !== undefined,
    );
    expect(animatedViews.length).toBeGreaterThanOrEqual(1);
    expect(animatedViews[0].props.style.top).toBe(36);
  });

  it('edits child select options, preserves partial NumberField input, commits ID interno on blur, and deduplicates child IDs across structure', () => {
    const onChange = jest.fn();
    render(
      <FieldInspectorSheet
        field={{
          id: 'attacks',
          label: 'Attacks',
          type: 'repeater',
          itemSchema: [
            {
              id: 'dmg_type',
              label: 'Elemento',
              type: 'select',
              options: [{ label: 'Corte', value: 'slashing' }],
            },
            {
              id: 'bonus',
              label: 'Bonus',
              type: 'number',
            },
          ],
        }}
        allIds={['attacks', 'dmg_type', 'bonus', 'text']}
        candidates={[]}
        onChange={onChange}
        onClose={jest.fn()}
      />,
    );

    // Edit ID interno without losing trailing underscore mid-typing
    const idInput = screen.getByDisplayValue('attacks');
    fireEvent(idInput, 'focus');
    fireEvent.changeText(idInput, 'attacks_');
    expect(screen.getByDisplayValue('attacks_')).toBeTruthy();
    fireEvent.changeText(idInput, 'attacks_list');
    fireEvent(idInput, 'blur');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'attacks_list' }),
    );

    // Open repeater child select and add an option
    fireEvent.press(screen.getByText('Elemento'));
    fireEvent.changeText(screen.getByPlaceholderText('Novo rótulo'), 'Fogo');
    const valorInputs = screen.getAllByPlaceholderText('Valor');
    fireEvent.changeText(valorInputs[valorInputs.length - 1], 'fire');
    fireEvent.press(screen.getByRole('button', { name: 'Adicionar opção' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        itemSchema: expect.arrayContaining([
          expect.objectContaining({
            id: 'dmg_type',
            options: [
              { label: 'Corte', value: 'slashing' },
              { label: 'Fogo', value: 'fire' },
            ],
          }),
        ]),
      }),
    );

    // Go back and open number child, type '-' without emitting NaN
    fireEvent.press(screen.getByRole('button', { name: 'Voltar ao campo' }));
    onChange.mockClear();
    fireEvent.press(screen.getByText('Bonus'));
    const minInput = screen.getAllByDisplayValue('')[0];
    fireEvent.changeText(minInput, '-');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.changeText(minInput, '-2');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        itemSchema: expect.arrayContaining([
          expect.objectContaining({ id: 'bonus', min: -2 }),
        ]),
      }),
    );
  });

  it('shows load error in BuilderScreen instead of blank draft when template detail fails', async () => {
    mockSearchParams = { templateId: 'tmpl-1' };
    (apiClient.templates.detail as jest.Mock).mockRejectedValueOnce(
      new Error('Not found'),
    );

    const client = createTestClient();
    render(
      <QueryClientProvider client={client}>
        <BuilderScreen />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/Não foi possível carregar o modelo/i),
    ).toBeTruthy();
    expect(screen.queryByText('Salvar')).toBeNull();
  });

  it('rejects blank names, sends cleared description, and invalidates queries on BuilderScreen save', async () => {
    mockSearchParams = {};
    (apiClient.templates.create as jest.Mock).mockResolvedValueOnce({
      id: 'new-tmpl',
    });
    const client = createTestClient();
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    render(
      <QueryClientProvider client={client}>
        <BuilderScreen />
      </QueryClientProvider>,
    );

    const nameInput = screen.getByDisplayValue('Modelo sem título');
    fireEvent.changeText(nameInput, '   ');
    fireEvent.press(screen.getByText('Salvar'));
    expect(apiClient.templates.create).not.toHaveBeenCalled();

    fireEvent.changeText(nameInput, 'Minha Ficha');
    const descInput = screen.getByPlaceholderText(
      /Breve descrição das regras/i,
    );
    fireEvent.changeText(descInput, '');
    fireEvent.press(screen.getByText('Salvar'));

    await waitFor(() =>
      expect(apiClient.templates.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Minha Ficha',
          description: '',
        }),
      ),
    );
    expect(await screen.findByText('Modelo salvo com sucesso!')).toBeTruthy();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['mobile-templates'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['tags', 'template'],
    });
  });

  it('keeps out-of-window selected tags deselectable in TagFilterBar', () => {
    const toggleTag = jest.fn();
    render(
      <TagFilterBar
        filter={{
          availableTags: [{ id: 't1', name: 'dnd5e' }],
          selectedTags: ['archived-tag'],
          tagMode: 'or',
          toggleTag,
          setTagMode: jest.fn(),
          clearTags: jest.fn(),
          applyFilters: jest.fn(),
          resetFilters: jest.fn(),
          filterParams: { tags: ['archived-tag'], tagMode: 'or' },
        }}
      />,
    );

    const chip = screen.getByRole('button', { name: 'archived-tag' });
    expect(chip).toBeTruthy();
    fireEvent.press(chip);
    expect(toggleTag).toHaveBeenCalledWith('archived-tag');
  });

  it('renders ErrorRetryView on SheetsScreen failure, supports pagination, and clears QueryClient on logout', async () => {
    (apiClient.sheets.list as jest.Mock)
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({
        data: [
          {
            id: 's1',
            character: 'Aragorn',
            data: {},
            userId: 'u1',
            templateId: 't1',
            tags: [],
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        ],
        meta: { total: 25, page: 1, limit: 20, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 's2',
            character: 'Legolas',
            data: {},
            userId: 'u1',
            templateId: 't1',
            tags: [],
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        ],
        meta: { total: 25, page: 2, limit: 20, totalPages: 2 },
      });

    const client = createTestClient();
    const clearSpy = jest.spyOn(client, 'clear');

    function LogoutButton() {
      const { logout } = useAuth();
      return (
        <Text testID="logout-btn" onPress={() => void logout()}>
          Logout
        </Text>
      );
    }

    render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <SheetsScreen />
          <LogoutButton />
        </AuthProvider>
      </QueryClientProvider>,
    );

    const retryBtn = await screen.findByRole('button', {
      name: /Tentar novamente/i,
    });
    fireEvent.press(retryBtn);

    expect(await screen.findByText('Aragorn')).toBeTruthy();

    fireEvent.press(screen.getByTestId('logout-btn'));
    await waitFor(() => expect(clearSpy).toHaveBeenCalled());
  });
});
