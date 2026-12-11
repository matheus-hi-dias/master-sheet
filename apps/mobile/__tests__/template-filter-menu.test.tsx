import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    templates: {
      list: jest.fn(),
    },
    tags: {
      list: jest.fn(),
    },
    sheets: {
      create: jest.fn(),
    },
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
}));

import { apiClient } from '@/lib/apiClient';
import TemplatesScreen from '../app/(tabs)/templates';

const mockTemplatesList = apiClient.templates.list as jest.Mock;
const mockTagsList = apiClient.tags.list as jest.Mock;

let activeQueryClient: QueryClient | null = null;

function renderTemplatesScreen() {
  activeQueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  return render(
    <QueryClientProvider client={activeQueryClient}>
      <TemplatesScreen />
    </QueryClientProvider>,
  );
}

describe('TemplatesScreen filter menu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTemplatesList.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 12, totalPages: 1 },
    });
    mockTagsList.mockResolvedValue([
      { id: '00000000-0000-4000-8000-000000000001', name: 'fantasia' },
      { id: '00000000-0000-4000-8000-000000000002', name: 'homebrew' },
    ]);
  });

  afterEach(() => {
    cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
  });

  it('opens filter menu via funnel button and reveals Sistemas and Tags submenus', async () => {
    renderTemplatesScreen();

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockTagsList).toHaveBeenCalledTimes(1));
    expect(mockTemplatesList).toHaveBeenLastCalledWith({
      search: undefined,
      system: undefined,
      scope: 'public',
      page: 1,
      limit: 12,
    });

    fireEvent.press(screen.getByTestId('open-filters-button'));

    const sistemasHeader = await screen.findByTestId('submenu-sistemas');
    const tagsHeader = screen.getByTestId('submenu-tags');

    expect(sistemasHeader.props.accessibilityState).toEqual({
      expanded: false,
    });
    expect(tagsHeader.props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByRole('button', { name: 'D&D 5e' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'fantasia' })).toBeNull();

    fireEvent.press(sistemasHeader);
    expect(screen.getByRole('button', { name: 'Todos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'D&D 5e' })).toBeTruthy();

    fireEvent.press(tagsHeader);
    expect(screen.getByRole('button', { name: 'fantasia' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'homebrew' })).toBeTruthy();
  });

  it('defers backend request until Aplicar filtros is pressed and closes the menu', async () => {
    renderTemplatesScreen();

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockTagsList).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('open-filters-button'));

    fireEvent.press(await screen.findByTestId('submenu-sistemas'));
    fireEvent.press(screen.getByRole('button', { name: 'D&D 5e' }));

    fireEvent.press(screen.getByTestId('submenu-tags'));
    fireEvent.press(screen.getByRole('button', { name: 'E' }));
    fireEvent.press(screen.getByRole('button', { name: 'fantasia' }));

    expect(mockTemplatesList).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('filter-menu-apply'));

    await waitFor(() =>
      expect(screen.queryByTestId('filter-menu-apply')).toBeNull(),
    );
    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(2));

    expect(mockTemplatesList).toHaveBeenLastCalledWith({
      search: undefined,
      system: 'dnd5e',
      scope: 'public',
      tags: ['fantasia'],
      tagMode: 'and',
      page: 1,
      limit: 12,
    });
  });

  it('clears applied filters, dispatches unfiltered backend request, and closes menu on Limpar filtros', async () => {
    renderTemplatesScreen();

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockTagsList).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('open-filters-button'));
    fireEvent.press(await screen.findByTestId('submenu-sistemas'));
    fireEvent.press(screen.getByRole('button', { name: 'D&D 5e' }));
    fireEvent.press(screen.getByTestId('submenu-tags'));
    fireEvent.press(screen.getByRole('button', { name: 'fantasia' }));
    fireEvent.press(screen.getByTestId('filter-menu-apply'));

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(2));

    fireEvent.press(screen.getByTestId('open-filters-button'));
    fireEvent.press(await screen.findByTestId('filter-menu-clear'));

    await waitFor(() =>
      expect(screen.queryByTestId('filter-menu-clear')).toBeNull(),
    );
    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(3));

    expect(mockTemplatesList).toHaveBeenLastCalledWith({
      search: undefined,
      system: undefined,
      scope: 'public',
      page: 1,
      limit: 12,
    });
  });

  it('closes without backend request on top close button and discards draft edits', async () => {
    renderTemplatesScreen();

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockTagsList).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('open-filters-button'));
    fireEvent.press(await screen.findByTestId('submenu-sistemas'));
    fireEvent.press(screen.getByRole('button', { name: 'D&D 5e' }));
    fireEvent.press(screen.getByTestId('submenu-tags'));
    fireEvent.press(screen.getByRole('button', { name: 'fantasia' }));

    fireEvent.press(screen.getByTestId('filter-menu-close'));

    await waitFor(() =>
      expect(screen.queryByTestId('filter-menu-close')).toBeNull(),
    );
    expect(mockTemplatesList).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('open-filters-button'));
    fireEvent.press(await screen.findByTestId('submenu-sistemas'));
    expect(
      screen.getByRole('button', { name: 'Todos' }).props.accessibilityState,
    ).toEqual({ selected: true });
    expect(
      screen.getByRole('button', { name: 'D&D 5e' }).props.accessibilityState,
    ).toEqual({ selected: false });

    fireEvent.press(screen.getByTestId('submenu-tags'));
    expect(
      screen.getByRole('button', { name: 'fantasia' }).props.accessibilityState,
    ).toEqual({ selected: false });
  });

  it('closes without backend request when tapping outside the menu backdrop', async () => {
    renderTemplatesScreen();

    await waitFor(() => expect(mockTemplatesList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockTagsList).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('open-filters-button'));
    fireEvent.press(await screen.findByTestId('submenu-sistemas'));
    fireEvent.press(screen.getByRole('button', { name: 'Vampire V5' }));

    fireEvent.press(screen.getByTestId('filter-menu-backdrop'));

    await waitFor(() =>
      expect(screen.queryByTestId('filter-menu-backdrop')).toBeNull(),
    );
    expect(mockTemplatesList).toHaveBeenCalledTimes(1);
  });
});
