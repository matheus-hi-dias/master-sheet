import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    sheets: {
      detail: jest.fn(),
      update: jest.fn(),
    },
    tags: {
      list: jest.fn().mockResolvedValue([]),
    },
  },
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '00000000-0000-4000-8000-000000000001' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));

import { apiClient } from '@/lib/apiClient';
import { mobileOfflineQueue } from '@/lib/offlineQueue';
import SheetViewScreen from '@/app/sheets/[id]';
import { FieldInput } from '@/components/sheet/FieldInput';
import { NumberStepper } from '@/components/sheet/NumberStepper';
import { RepeaterList } from '@/components/sheet/RepeaterList';
import { SheetTagsModal } from '@/components/sheet/SheetTagsModal';

const sheetFixture = {
  id: '00000000-0000-4000-8000-000000000001',
  character: 'Gandalf',
  userId: '00000000-0000-4000-8000-000000000010',
  templateId: '00000000-0000-4000-8000-000000000020',
  data: { name: 'Gandalf', notes: 'Wizard' },
  computed: {},
  tags: [{ id: 't1', name: 'party' }],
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
                { id: 'name', label: 'Nome', type: 'text' as const },
                { id: 'notes', label: 'Notas', type: 'textarea' as const },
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

let activeQueryClient: QueryClient | null = null;

function renderSheetScreen() {
  activeQueryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={activeQueryClient}>
      <SheetViewScreen />
    </QueryClientProvider>,
  );
}

describe('Mobile sheet editor components & autosave', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await mobileOfflineQueue.clear();
    (apiClient.sheets.detail as jest.Mock).mockResolvedValue(sheetFixture);
    (apiClient.sheets.update as jest.Mock).mockResolvedValue(sheetFixture);
  });

  afterEach(async () => {
    cleanup();
    await mobileOfflineQueue.clear();
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('disables NumberStepper at min/max bounds and increments from clamped current', () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <NumberStepper value={1} min={5} max={10} step={2} onChange={onChange} />,
    );

    const decBtn = screen.getByRole('button', { name: 'Diminuir' });
    const incBtn = screen.getByRole('button', { name: 'Aumentar' });
    expect(decBtn.props.accessibilityState).toEqual({ disabled: true });
    expect(incBtn.props.accessibilityState).toEqual({ disabled: false });

    fireEvent.press(incBtn);
    expect(onChange).toHaveBeenCalledWith(7);

    rerender(
      <NumberStepper
        value={10}
        min={5}
        max={10}
        step={2}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Aumentar' }).props.accessibilityState,
    ).toEqual({ disabled: true });
  });

  it('forwards maxLength to textarea FieldInput and RepeaterList text/textarea inputs', () => {
    render(
      <>
        <FieldInput
          field={{
            id: 'bio',
            label: 'Bio',
            type: 'textarea',
            maxLength: 140,
          }}
          value="abc"
          context={{}}
          onChange={jest.fn()}
        />
        <RepeaterList
          items={[{ weapon: 'Sword', desc: 'Sharp' }]}
          itemSchema={[
            { id: 'weapon', label: 'Weapon', type: 'text', maxLength: 30 },
            { id: 'desc', label: 'Desc', type: 'textarea', maxLength: 80 },
          ]}
          onChange={jest.fn()}
        />
      </>,
    );

    expect(screen.getByDisplayValue('abc').props.maxLength).toBe(140);
    expect(screen.getByDisplayValue('Sword').props.maxLength).toBe(30);
    expect(screen.getByDisplayValue('Sharp').props.maxLength).toBe(80);
  });

  it('debounces rapid sheet edits into one PATCH, avoids typing clobber, and flushes on unmount', async () => {
    jest.useFakeTimers();
    let resolveFirstUpdate!: (value: unknown) => void;
    (apiClient.sheets.update as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirstUpdate = resolve;
        }),
    );

    const { unmount } = renderSheetScreen();
    const nameInput = await screen.findByDisplayValue('Gandalf');

    fireEvent.changeText(nameInput, 'Mithrandir');
    fireEvent.changeText(nameInput, 'Gandalf the Grey');
    expect(apiClient.sheets.update).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(500);
    });

    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledTimes(1),
    );
    expect(apiClient.sheets.update).toHaveBeenCalledWith(sheetFixture.id, {
      data: { name: 'Gandalf the Grey' },
    });

    // User keeps typing while first mutation is in flight; resolving first update must NOT clobber
    fireEvent.changeText(nameInput, 'Gandalf the White');
    await act(async () => {
      resolveFirstUpdate({
        ...sheetFixture,
        data: { name: 'Gandalf the Grey', notes: 'Wizard' },
      });
    });
    expect(screen.getByDisplayValue('Gandalf the White')).toBeTruthy();

    // Unmount before second debounce timer fires -> flushes pending patch
    unmount();
    await waitFor(() =>
      expect(apiClient.sheets.update).toHaveBeenCalledTimes(2),
    );
    expect(apiClient.sheets.update).toHaveBeenLastCalledWith(sheetFixture.id, {
      data: { name: 'Gandalf the White' },
    });
  });

  it('preserves SheetTagsModal draftTags and input when parent re-renders with fresh tags array', () => {
    activeQueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const { rerender } = render(
      <QueryClientProvider client={activeQueryClient}>
        <SheetTagsModal
          visible
          tags={['party']}
          onClose={jest.fn()}
          onSave={jest.fn()}
        />
      </QueryClientProvider>,
    );

    const input = screen.getByPlaceholderText(/Nova tag/i);
    fireEvent.changeText(input, 'boss');

    rerender(
      <QueryClientProvider client={activeQueryClient}>
        <SheetTagsModal
          visible
          tags={['party']}
          onClose={jest.fn()}
          onSave={jest.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByDisplayValue('boss')).toBeTruthy();
  });
});
