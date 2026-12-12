import { render, screen } from '@testing-library/react-native';
import { ApiError } from '@master-sheet/api-client';
import VerifyEmailScreen from '@/app/auth/verify-email';
import { apiClient } from '@/lib/apiClient';

jest.mock('@/lib/apiClient', () => ({
  apiClient: {
    auth: {
      verifyEmail: jest.fn(),
    },
  },
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ token: 'test-token' }),
  useRouter: () => ({ replace: jest.fn() }),
}));

const mockVerifyEmail = apiClient.auth.verifyEmail as jest.Mock;

describe('VerifyEmailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('verifies the token and shows the success state', async () => {
    mockVerifyEmail.mockResolvedValueOnce({ message: 'Email verified' });

    render(<VerifyEmailScreen />);

    expect(
      await screen.findByText(/E-mail verificado com sucesso/i),
    ).toBeTruthy();
    expect(screen.getByText('E-mail verificado')).toBeTruthy();
    expect(screen.queryByText('Verificando...')).toBeNull();
    expect(mockVerifyEmail).toHaveBeenCalledWith({
      token: 'test-token',
    });
  });

  it('shows the API error message when verification fails', async () => {
    mockVerifyEmail.mockRejectedValueOnce(
      new ApiError({
        status: 401,
        message: 'Token expirado',
        codes: [],
        issues: [],
      }),
    );

    render(<VerifyEmailScreen />);

    expect(await screen.findByText(/Token expirado/i)).toBeTruthy();
    expect(screen.getByText('Falha na verificação')).toBeTruthy();
    expect(screen.queryByText('Verificando...')).toBeNull();
  });
});
