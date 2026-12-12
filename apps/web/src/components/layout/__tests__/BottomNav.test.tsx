import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockLogout = jest.fn().mockResolvedValue(undefined);
const mockSetTheme = jest.fn();

jest.mock('../../../store/useAuthStore', () => ({
  useAuthStore: (selector: (s: { logout: () => Promise<void> }) => unknown) =>
    selector({ logout: mockLogout }),
}));

jest.mock('../../../store/useThemeStore', () => ({
  useThemeStore: () => ({
    theme: 'dark',
    setTheme: mockSetTheme,
  }),
}));

import { BottomNav } from '../BottomNav';

describe('BottomNav', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders navigation links plus Theme Toggle and Logout controls for <1024px viewports', async () => {
    render(
      <MemoryRouter initialEntries={['/fichas']}>
        <Routes>
          <Route path="/fichas" element={<BottomNav />} />
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /Fichas/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Modelos/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Builder/i }),
    ).toBeInTheDocument();

    const themeBtn = screen.getByRole('button', { name: /Tema/i });
    fireEvent.click(themeBtn);
    expect(mockSetTheme).toHaveBeenCalledWith('light');

    const logoutBtn = screen.getByRole('button', { name: /Sair/i });
    fireEvent.click(logoutBtn);

    await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });
});
