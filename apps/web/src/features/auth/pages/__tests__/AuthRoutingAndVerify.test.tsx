import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

jest.mock('../../../../lib/apiClient', () => ({
  apiClient: {
    auth: {
      login: jest.fn(),
      logout: jest.fn(),
      refresh: jest.fn(),
      verifyEmail: jest.fn().mockResolvedValue({ status: 'success' }),
    },
    sheets: {
      list: jest.fn().mockResolvedValue({
        data: [],
        meta: { total: 0, page: 1, limit: 12, totalPages: 1 },
      }),
    },
    tags: {
      list: jest.fn().mockResolvedValue([]),
    },
  },
  webTokenProvider: {
    subscribe: jest.fn(),
    setSession: jest.fn(),
    clearSession: jest.fn(),
    refresh: jest.fn().mockResolvedValue(false),
  },
}));

import { apiClient } from '../../../../lib/apiClient';
import { AppRoutes } from '../../../../App';
import { useAuthStore } from '../../../../store/useAuthStore';
import EmailVerify from '../EmailVerify';

function renderWithAppRoutes(initialEntry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Auth routing, bootstrap gate & StrictMode email verify', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      isAuthenticated: false,
      isBootstrapping: false,
      accessToken: null,
    });
  });

  it('allows unauthenticated access to /email-verify, /verify-email, and /email-verified', async () => {
    const { unmount } = renderWithAppRoutes('/email-verify');
    expect(
      screen.getByRole('heading', { name: /Verificar e-mail/i }),
    ).toBeInTheDocument();
    unmount();

    const { unmount: unmountAlias } = renderWithAppRoutes('/verify-email');
    expect(
      screen.getByRole('heading', { name: /Verificar e-mail/i }),
    ).toBeInTheDocument();
    unmountAlias();

    renderWithAppRoutes('/email-verified?status=success');
    expect(
      await screen.findByText(/Seu e-mail foi verificado com sucesso/i),
    ).toBeInTheDocument();
  });

  it('holds ProtectedRoute until bootstrap settles rather than redirecting deep links prematurely', async () => {
    useAuthStore.setState({
      isAuthenticated: false,
      isBootstrapping: true,
      accessToken: null,
    });

    renderWithAppRoutes('/fichas');
    expect(
      screen.queryByRole('button', { name: /Entrar na Plataforma/i }),
    ).not.toBeInTheDocument();

    act(() => {
      useAuthStore.setState({
        isAuthenticated: true,
        isBootstrapping: false,
        accessToken: 'token-123',
      });
    });

    expect(
      await screen.findByRole('heading', { name: 'Fichas' }),
    ).toBeInTheDocument();
  });

  it('submits EmailVerify token only once under React StrictMode and uses shared Button', async () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/email-verify?token=strict-token']}>
          <EmailVerify />
        </MemoryRouter>
      </StrictMode>,
    );

    await waitFor(() =>
      expect(apiClient.auth.verifyEmail).toHaveBeenCalledTimes(1),
    );
    expect(apiClient.auth.verifyEmail).toHaveBeenCalledWith({
      token: 'strict-token',
    });
    const submitBtn = screen.getByRole('button', { name: /Verificar e-mail/i });
    expect(submitBtn.className).not.toContain('btn-primary');
  });
});
