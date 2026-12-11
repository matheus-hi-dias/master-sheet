import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';

jest.mock('../../../lib/apiClient', () => ({
  apiClient: {
    tags: {
      list: jest.fn(),
    },
  },
}));

import { apiClient } from '../../../lib/apiClient';
import { useTagFilterState } from '../../../hooks/useTagFilterState';
import { TagAutocomplete } from '../TagAutocomplete';

function renderAutocomplete(onChange = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TagAutocomplete scope="template" value={[]} onChange={onChange} />
    </QueryClientProvider>,
  );
}

describe('TagAutocomplete & useTagFilterState', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.tags.list as jest.Mock).mockResolvedValue([
      { id: 't1', name: 'dnd5e' },
    ]);
  });

  it('keeps dropdown open on mouseDown and internal relatedTarget blur, closes on external blur or Escape, and prevents Enter submit', async () => {
    renderAutocomplete();
    const input = screen.getByPlaceholderText('Add tag…');
    fireEvent.focus(input);

    const suggestionBtn = await screen.findByRole('button', {
      name: 'dnd5e',
    });
    const popover = suggestionBtn.closest('div');
    expect(popover).toHaveClass('z-30');

    const mouseDownEvent = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    popover!.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);

    // Blur moving focus inside the same TagAutocomplete container keeps dropdown open
    fireEvent.blur(input, { relatedTarget: suggestionBtn });
    expect(screen.getByRole('button', { name: 'dnd5e' })).toBeInTheDocument();

    // Blur moving focus outside closes dropdown immediately
    fireEvent.blur(input, { relatedTarget: document.body });
    expect(
      screen.queryByRole('button', { name: 'dnd5e' }),
    ).not.toBeInTheDocument();

    // Re-focus and test Escape + Enter guard
    fireEvent.focus(input);
    expect(
      await screen.findByRole('button', { name: 'dnd5e' }),
    ).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(
      screen.queryByRole('button', { name: 'dnd5e' }),
    ).not.toBeInTheDocument();

    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(true);
  });

  it('calls onChange when useTagFilterState.clearTags is invoked', () => {
    const onChange = jest.fn();
    const { result } = renderHook(() => useTagFilterState(onChange));

    act(() => {
      result.current.setSelectedTags(['dnd5e']);
    });
    expect(onChange).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.clearTags();
    });
    expect(result.current.selectedTags).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
