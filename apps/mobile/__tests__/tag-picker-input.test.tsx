import React, { useState } from 'react';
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
    tags: {
      list: jest.fn(),
    },
  },
}));

import { apiClient } from '@/lib/apiClient';
import { TagPickerInput } from '../components/TagPickerInput';

function PickerHarness({
  initialTags = [],
  onChange,
}: {
  initialTags?: string[];
  onChange: (next: string[]) => void;
}) {
  const [tags, setTags] = useState(initialTags);
  return (
    <TagPickerInput
      scope="template"
      value={tags}
      onChange={(next) => {
        setTags(next);
        onChange(next);
      }}
      placeholder="ex.: d&d, fantasia"
    />
  );
}

let activeQueryClient: QueryClient | null = null;

function renderPicker(initialTags: string[] = [], onChange = jest.fn()) {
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
      <PickerHarness initialTags={initialTags} onChange={onChange} />
    </QueryClientProvider>,
  );
}

describe('TagPickerInput', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.tags.list as jest.Mock).mockResolvedValue([
      { id: '00000000-0000-4000-8000-000000000001', name: 'dnd5e' },
      { id: '00000000-0000-4000-8000-000000000002', name: 'fantasy' },
    ]);
  });

  afterEach(() => {
    cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
  });

  it('fetches template tag suggestions on focus and adds a tapped suggestion', async () => {
    const onChange = jest.fn();
    renderPicker([], onChange);

    const input = screen.getByPlaceholderText('ex.: d&d, fantasia');
    fireEvent(input, 'focus');

    await waitFor(() =>
      expect(apiClient.tags.list).toHaveBeenCalledWith({
        scope: 'template',
        search: undefined,
      }),
    );

    const suggestionChip = await screen.findByRole('button', { name: 'dnd5e' });
    fireEvent.press(suggestionChip);

    expect(onChange).toHaveBeenCalledWith(['dnd5e']);
    expect(
      screen.getByRole('button', { name: 'Remover tag dnd5e' }),
    ).toBeTruthy();
  });

  it('creates normalized tags on comma/submit and removes selected tags on tap', async () => {
    const onChange = jest.fn();
    renderPicker(['dnd5e'], onChange);

    const input = screen.getByDisplayValue('');
    fireEvent(input, 'focus');
    await waitFor(() => expect(apiClient.tags.list).toHaveBeenCalledTimes(1));
    fireEvent.changeText(input, '  Homebrew ,');

    expect(onChange).toHaveBeenLastCalledWith(['dnd5e', 'homebrew']);

    fireEvent.changeText(input, 'Dark Sun');
    const createChip = await screen.findByRole('button', {
      name: '+ Criar "dark sun"',
    });
    fireEvent.press(createChip);

    expect(onChange).toHaveBeenLastCalledWith([
      'dnd5e',
      'homebrew',
      'dark sun',
    ]);

    const removeChip = screen.getByRole('button', {
      name: 'Remover tag homebrew',
    });
    fireEvent.press(removeChip);

    expect(onChange).toHaveBeenLastCalledWith(['dnd5e', 'dark sun']);
  });
});
