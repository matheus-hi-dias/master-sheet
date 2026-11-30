import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
  },
}));

jest.mock('../../../../lib/apiClient', () => ({
  apiClient: {
    sheets: {
      detail: jest.fn(),
      update: jest.fn(),
    },
  },
}));

import { toast } from 'sonner';
import { apiClient } from '../../../../lib/apiClient';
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
                {
                  id: 'str_mod',
                  label: 'STR Mod',
                  type: 'formula' as const,
                  expression: 'floor((str - 10) / 2)',
                  dependencies: ['str'],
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

function renderEditor() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/sheets/${detailFixture.id}`]}>
        <Routes>
          <Route path="/sheets/:id" element={<SheetEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SheetEditorPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.sheets.detail as jest.Mock).mockResolvedValue(detailFixture);
  });

  it('loads the sheet, debounces autosave edits, and opens Quick Roll overlay', async () => {
    (apiClient.sheets.update as jest.Mock).mockResolvedValue({
      ...detailFixture,
      data: { str: 14 },
      computed: { str_mod: 2 },
    });

    renderEditor();
    const charInput = await screen.findByLabelText('Nome do personagem');
    expect(charInput).toHaveValue('Gandalf');

    const strInput = screen.getByLabelText(/Strength/i);
    fireEvent.change(strInput, { target: { value: '14' } });

    expect(apiClient.sheets.update).not.toHaveBeenCalled();

    await waitFor(
      () =>
        expect(apiClient.sheets.update).toHaveBeenCalledWith(detailFixture.id, {
          data: { str: 14 },
        }),
      { timeout: 2000 },
    );

    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      fireEvent.click(screen.getByRole('button', { name: /Quick Roll/i }));
      expect(
        screen.getByRole('dialog', { name: 'Quick Roll' }),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /STR Mod/i }));
      expect(screen.getByText('13')).toBeInTheDocument();
      expect(screen.getByText('d20 (11) +2')).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole('button', { name: 'Fechar Quick Roll' }),
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Rolar atributo (str)' }),
      );
      expect(
        screen.getByRole('dialog', { name: 'Quick Roll' }),
      ).toBeInTheDocument();
      expect(screen.getByText('d20 (11) +14')).toBeInTheDocument();
    } finally {
      randomSpy.mockRestore();
    }
  });

  it('rolls back data edit and surfaces toast error when update fails', async () => {
    (apiClient.sheets.update as jest.Mock).mockRejectedValue(
      new Error('Save failed'),
    );

    renderEditor();
    const strInput = await screen.findByLabelText(/Strength/i);
    fireEvent.change(strInput, { target: { value: '18' } });

    await waitFor(() => expect(toast.error).toHaveBeenCalled(), {
      timeout: 2000,
    });
    expect(screen.getByLabelText(/Strength/i)).toHaveValue(10);
    expect(screen.getByTestId('save-status')).toHaveTextContent(
      'Erro ao salvar',
    );
  });

  it('cancels pending autosave, renders field error, and restores Salvo status on baseline revert', async () => {
    renderEditor();
    const strInput = await screen.findByLabelText(/Strength/i);

    fireEvent.change(strInput, { target: { value: '16' } });
    fireEvent.change(strInput, { target: { value: '0' } });

    await waitFor(() =>
      expect(screen.getByTestId('save-status')).toHaveTextContent(
        'Erro ao salvar',
      ),
    );
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(2);

    fireEvent.change(strInput, { target: { value: '10' } });
    await waitFor(() =>
      expect(screen.getByTestId('save-status')).toHaveTextContent('Salvo'),
    );

    await new Promise((resolve) => setTimeout(resolve, 650));
    expect(apiClient.sheets.update).not.toHaveBeenCalled();
  });

  it('rolls back character edit and surfaces toast error when update fails', async () => {
    (apiClient.sheets.update as jest.Mock).mockRejectedValue(
      new Error('Save failed'),
    );

    renderEditor();
    const charInput = await screen.findByLabelText('Nome do personagem');
    fireEvent.change(charInput, { target: { value: 'Mithrandir' } });
    fireEvent.blur(charInput);

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByLabelText('Nome do personagem')).toHaveValue('Gandalf');
    expect(screen.getByTestId('save-status')).toHaveTextContent(
      'Erro ao salvar',
    );
  });
});
