import React from 'react';
import { Animated, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { TemplateStructure } from '@master-sheet/contracts';

const mockRouterPush = jest.fn();
const mockRouterBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockRouterPush,
    back: mockRouterBack,
    replace: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    templates: {
      detail: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    tags: {
      list: jest.fn().mockResolvedValue([]),
    },
  },
}));

import { apiClient } from '@/lib/apiClient';
import BuilderScreen from '@/app/builder';
import { computeDragTargetIndex } from '@/components/builder/DraggableBuilderList';
import { MobileJsonModal } from '@/components/builder/MobileJsonModal';

let activeQueryClient: QueryClient | null = null;

function renderBuilderScreen() {
  activeQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={activeQueryClient}>
        <BuilderScreen />
      </QueryClientProvider>
    </GestureHandlerRootView>,
  );
}

const sampleStructure: TemplateStructure = {
  system: 'vampire_v5',
  version: 1,
  tabs: [
    {
      id: 'tab_a',
      label: 'Atributos',
      sections: [
        {
          id: 'sec_a',
          title: 'Físicos',
          columns: 1,
          fields: [
            { type: 'number', id: 'forca', label: 'Força', defaultValue: 2 },
            {
              type: 'number',
              id: 'destreza',
              label: 'Destreza',
              defaultValue: 2,
            },
          ],
        },
        {
          id: 'sec_b',
          title: 'Sociais',
          columns: 1,
          fields: [],
        },
      ],
    },
    {
      id: 'tab_b',
      label: 'Disciplinas',
      sections: [
        {
          id: 'sec_c',
          title: 'Poderes',
          columns: 1,
          fields: [],
        },
      ],
    },
  ],
};

describe('Mobile builder parity: drag-and-drop & raw JSON import/export', () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

  it('computeDragTargetIndex computes forward, backward, and clamped target indices', () => {
    const heights = [64, 64, 64];
    expect(computeDragTargetIndex(0, 75, heights, 8, 3)).toBe(1);
    expect(computeDragTargetIndex(0, 150, heights, 8, 3)).toBe(2);
    expect(computeDragTargetIndex(2, -75, heights, 8, 3)).toBe(1);
    expect(computeDragTargetIndex(0, 500, heights, 8, 3)).toBe(2);
    expect(computeDragTargetIndex(0, -500, heights, 8, 3)).toBe(0);
    expect(computeDragTargetIndex(0, 100, [64], 8, 1)).toBe(0);
  });

  it('reorders tabs, sections, and fields via drag-and-drop and preserves chevron fallback', async () => {
    (apiClient.templates.create as jest.Mock).mockResolvedValue({
      id: 'new-tmpl',
    });

    renderBuilderScreen();

    // Add a second tab so drag handles render.
    fireEvent.press(screen.getByText('+ Adicionar aba'));
    expect(screen.getAllByPlaceholderText('Nome da aba')).toHaveLength(2);
    fireEvent.changeText(
      screen.getAllByPlaceholderText('Nome da aba')[0],
      'Principal',
    );
    fireEvent.changeText(
      screen.getAllByPlaceholderText('Nome da aba')[1],
      'Combate',
    );
    expect(
      screen.getAllByPlaceholderText('Nome da aba').map((n) => n.props.value),
    ).toEqual(['Principal', 'Combate']);

    await act(async () => {
      const ctrl = createGestureController('tab-drag-0');
      ctrl.begin({ translationY: 0 });
      ctrl.activate({ translationY: 0 });
      ctrl.update({ translationY: 80 });
      ctrl.end({ translationY: 80 });
    });

    const reorderedTabs = screen.getAllByPlaceholderText('Nome da aba');
    expect(reorderedTabs[0].props.value).toBe('Combate');
    expect(reorderedTabs[1].props.value).toBe('Principal');

    // Verify chevron fallback moves 'Principal' back up, then drag restores 'Combate' first.
    const upButtons = screen.getAllByRole('button', {
      name: 'Mover para cima',
    });
    fireEvent.press(upButtons[1]);
    expect(screen.getAllByPlaceholderText('Nome da aba')[0].props.value).toBe(
      'Principal',
    );
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Mover para baixo' })[0],
    );
    expect(screen.getAllByPlaceholderText('Nome da aba')[0].props.value).toBe(
      'Combate',
    );

    // Drill into first tab ('Combate') and add a second section.
    fireEvent.press(screen.getAllByPlaceholderText('Nome da aba')[0]);
    fireEvent.press(screen.getByText('+ Adicionar seção'));
    expect(screen.getAllByPlaceholderText('Título da seção')).toHaveLength(2);
    fireEvent.changeText(
      screen.getAllByPlaceholderText('Título da seção')[0],
      'Sec A',
    );
    fireEvent.changeText(
      screen.getAllByPlaceholderText('Título da seção')[1],
      'Sec B',
    );

    await act(async () => {
      const ctrl = createGestureController('section-drag-0');
      ctrl.begin({ translationY: 0 });
      ctrl.activate({ translationY: 0 });
      ctrl.update({ translationY: 80 });
      ctrl.end({ translationY: 80 });
    });

    const reorderedSections = screen.getAllByPlaceholderText('Título da seção');
    expect(reorderedSections[0].props.value).toBe('Sec B');
    expect(reorderedSections[1].props.value).toBe('Sec A');

    // Drill into 'Sec B' and add two fields, then reorder via drag and verify persistence.
    fireEvent.press(reorderedSections[0]);
    fireEvent.press(screen.getByText('Número'));
    fireEvent.press(screen.getByLabelText('Fechar inspetor'));
    fireEvent.press(screen.getByText('Texto'));
    fireEvent.press(screen.getByLabelText('Fechar inspetor'));

    await act(async () => {
      const ctrl = createGestureController('field-drag-0');
      ctrl.begin({ translationY: 0 });
      ctrl.activate({ translationY: 0 });
      ctrl.update({ translationY: 80 });
      ctrl.end({ translationY: 80 });
    });

    fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(apiClient.templates.create).toHaveBeenCalled());

    const payload = (apiClient.templates.create as jest.Mock).mock.calls[0][0];
    expect(
      payload.structure.tabs.map((t: { label: string }) => t.label),
    ).toEqual(['Combate', 'Principal']);
    expect(
      payload.structure.tabs[0].sections.map((s: { title: string }) => s.title),
    ).toEqual(['Sec B', 'Sec A']);
    expect(
      payload.structure.tabs[0].sections[0].fields.map(
        (f: { type: string }) => f.type,
      ),
    ).toEqual(['text', 'number']);
  });

  it('MobileJsonModal exports JSON via Clipboard & Share and validates imports with translated errors', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({
      action: Share.sharedAction,
      activityType: undefined,
    });
    const onImport = jest.fn();
    const onClose = jest.fn();

    render(
      <MobileJsonModal
        visible
        structure={sampleStructure}
        onClose={onClose}
        onImport={onImport}
      />,
    );

    const exported = JSON.stringify(sampleStructure, null, 2);
    expect(screen.getByDisplayValue(exported)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Copiar' }));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(exported);
    expect(screen.getByText('Copiado!')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Compartilhar' }));
    });
    expect(shareSpy).toHaveBeenCalledWith({
      message: exported,
      title: 'template-structure.json',
    });

    // Switch to Import mode, paste invalid JSON, verify error & no mutation.
    fireEvent.press(screen.getByRole('button', { name: 'Importar' }));
    fireEvent.changeText(
      screen.getByPlaceholderText('{"system": "dnd5e", ...}'),
      '{invalid',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Validar e importar' }));
    expect(screen.getByText('Valor inválido.')).toBeTruthy();
    expect(onImport).not.toHaveBeenCalled();

    // Paste via Clipboard and validate successful import.
    (Clipboard.getStringAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify(sampleStructure),
    );
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Colar' }));
    });
    fireEvent.press(screen.getByRole('button', { name: 'Validar e importar' }));
    expect(onImport).toHaveBeenCalledWith(sampleStructure);
  });

  it('importing valid JSON in BuilderScreen updates structure/system and resets drill-down to tabs', async () => {
    (apiClient.templates.create as jest.Mock).mockResolvedValue({
      id: 'imported-tmpl',
    });

    renderBuilderScreen();

    // Drill down to sections level before importing.
    fireEvent.press(screen.getByPlaceholderText('Nome da aba'));
    expect(screen.getByText(/Seções de/)).toBeTruthy();

    fireEvent.press(
      screen.getByRole('button', { name: 'Importar ou exportar JSON' }),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Importar' }));
    fireEvent.changeText(
      screen.getByPlaceholderText('{"system": "dnd5e", ...}'),
      JSON.stringify(sampleStructure),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Validar e importar' }));

    await waitFor(() =>
      expect(
        screen.getByText('Estrutura JSON importada com sucesso!'),
      ).toBeTruthy(),
    );

    // Drill-down reset back to tabs level showing imported tabs.
    const tabs = screen.getAllByPlaceholderText('Nome da aba');
    expect(tabs.map((t) => t.props.value)).toEqual([
      'Atributos',
      'Disciplinas',
    ]);

    fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(apiClient.templates.create).toHaveBeenCalled());
    const payload = (apiClient.templates.create as jest.Mock).mock.calls[0][0];
    expect(payload.system).toBe('vampire_v5');
    expect(payload.structure).toEqual(sampleStructure);
  });
});
