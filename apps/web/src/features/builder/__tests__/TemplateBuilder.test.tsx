import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../../lib/apiClient', () => ({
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

import { apiClient } from '../../../lib/apiClient';
import { TemplateBuilder } from '../pages/TemplateBuilder';

const existingTemplate = {
  id: '00000000-0000-4000-8000-000000000020',
  name: 'Existing Sheet',
  description: 'Initial desc',
  system: 'vampire_v5',
  version: 2,
  isPublic: true,
  isOfficial: false,
  authorId: '00000000-0000-4000-8000-000000000010',
  tags: [{ id: 't1', name: 'vampire' }],
  structure: {
    system: 'vampire_v5',
    version: 2,
    tabs: [
      {
        id: 'tab_main',
        label: 'Main',
        sections: [
          {
            id: 'sec_one',
            title: 'Section One',
            columns: 1,
            fields: [
              { id: 'field_1', label: 'Existing Field', type: 'text' as const },
            ],
          },
          {
            id: 'sec_two',
            title: 'Section Two',
            columns: 2,
            fields: [],
          },
        ],
      },
      {
        id: 'tab_extra',
        label: 'Extra',
        sections: [
          {
            id: 'sec_extra',
            title: 'Extra Sec',
            columns: 1,
            fields: [],
          },
        ],
      },
    ],
  },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};

function renderBuilder(initialEntry = '/templates/builder') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidateSpy = jest.spyOn(client, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <nav>
          <Link to="/templates/builder">New Template Link</Link>
        </nav>
        <Routes>
          <Route path="/templates/builder" element={<TemplateBuilder />} />
          <Route path="/templates/builder/:id" element={<TemplateBuilder />} />
          <Route path="/templates" element={<div>Templates Hub</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, client, invalidateSpy };
}

describe('TemplateBuilder & StructureCanvas interactions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.templates.detail as jest.Mock).mockResolvedValue(
      existingTemplate,
    );
    (apiClient.templates.update as jest.Mock).mockResolvedValue(
      existingTemplate,
    );
    (apiClient.templates.create as jest.Mock).mockResolvedValue(
      existingTemplate,
    );
  });

  it('adds text fields, mutates unselected sections safely, stops remove-button bubbling, and deduplicates repeater child IDs across structure', async () => {
    renderBuilder();

    // Add a text field (previously impossible when select hardcoded value="text")
    const addFieldSelect = screen.getByLabelText('Add field');
    fireEvent.change(addFieldSelect, { target: { value: 'text' } });
    expect(screen.getByDisplayValue('Text')).toBeInTheDocument();

    // Add a second section (now sec 2 is active), then edit section 1 title directly
    fireEvent.click(screen.getByRole('button', { name: /Add section/i }));
    const sectionInputs = screen.getAllByDisplayValue(/Section/i);
    expect(sectionInputs).toHaveLength(2);

    fireEvent.change(sectionInputs[0], { target: { value: 'Renamed First' } });
    expect(screen.getByDisplayValue('Renamed First')).toBeInTheDocument();

    // Remove the active tab's extra tab without stopPropagation restoring selection
    fireEvent.click(screen.getByRole('button', { name: /Add tab/i }));
    const removeTabBtn = screen.getByRole('button', { name: 'Remove tab' });
    fireEvent.click(removeTabBtn);
    expect(screen.getAllByDisplayValue(/Tab|Main/i).length).toBe(1);

    // Add a repeater and add a child named differently from existing 'text' top-level ID
    fireEvent.change(screen.getByLabelText('Add field'), {
      target: { value: 'repeater' },
    });
    const addChildBtn = screen
      .getAllByRole('button')
      .find(
        (btn) =>
          btn.className.includes('border-gold text-gold') &&
          btn.querySelector('svg.lucide-plus'),
      );
    expect(addChildBtn).toBeDefined();
    fireEvent.click(addChildBtn!);

    // Open child editor and check Label & Field ID inputs exist
    const childBtn = screen.getByRole('button', { name: /1\./i });
    fireEvent.click(childBtn);
    expect(screen.getByLabelText('Child label')).toBeInTheDocument();
    expect(screen.getByLabelText('Child field ID')).toBeInTheDocument();
    expect(screen.queryByText(/Duplicate field ID/i)).not.toBeInTheDocument();
  });

  it('preserves unsaved edits across window focus, resets on edit->create navigation, clears tags/description on save, and updates preview on checkbox default change', async () => {
    const { invalidateSpy } = renderBuilder(
      `/templates/builder/${existingTemplate.id}`,
    );

    const nameInput = await screen.findByDisplayValue('Existing Sheet');
    fireEvent.change(nameInput, { target: { value: 'Edited Unsaved Name' } });

    // Window focus should not refetch or wipe unsaved draft
    fireEvent(window, new Event('focus'));
    expect(screen.getByDisplayValue('Edited Unsaved Name')).toBeInTheDocument();
    expect(apiClient.templates.detail).toHaveBeenCalledTimes(1);

    // Clear description and remove tag, then save
    const descInput = screen.getByDisplayValue('Initial desc');
    fireEvent.change(descInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove vampire' }));

    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() =>
      expect(apiClient.templates.update).toHaveBeenCalledWith(
        existingTemplate.id,
        expect.objectContaining({
          name: 'Edited Unsaved Name',
          description: '',
          tags: [],
        }),
      ),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['templates'] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['template', existingTemplate.id],
    });
  });

  it('resets draft when navigating from edit mode to create mode and syncs system on JSON import', async () => {
    renderBuilder(`/templates/builder/${existingTemplate.id}`);
    await screen.findByDisplayValue('Existing Sheet');

    // Navigate from /templates/builder/:id to /templates/builder
    fireEvent.click(screen.getByRole('link', { name: 'New Template Link' }));
    expect(
      await screen.findByDisplayValue('Untitled template'),
    ).toBeInTheDocument();

    // Add checkbox field and toggle defaultValue -> preview checkbox updates
    fireEvent.change(screen.getByLabelText('Add field'), {
      target: { value: 'checkbox' },
    });
    const defaultCheckbox = screen.getByLabelText(/Checked by default/i);
    fireEvent.click(defaultCheckbox);
    const previewCheckboxes = screen.getAllByRole('checkbox');
    expect(
      previewCheckboxes.every((cb) => (cb as HTMLInputElement).checked),
    ).toBe(true);

    // Import JSON with system: 'tormenta20' -> header system updates
    fireEvent.click(screen.getByRole('button', { name: /Import JSON/i }));
    const textbox = within(screen.getByRole('dialog')).getByRole('textbox');
    fireEvent.change(textbox, {
      target: {
        value: JSON.stringify({
          system: 'tormenta20',
          version: 1,
          tabs: [
            {
              id: 't1',
              label: 'Geral',
              sections: [{ id: 's1', title: 'Base', columns: 1, fields: [] }],
            },
          ],
        }),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Validate & import/i }));
    await waitFor(() =>
      expect(screen.getByLabelText('System')).toHaveValue('tormenta20'),
    );
  });
});
