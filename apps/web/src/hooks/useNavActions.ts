import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useThemeStore } from '../store/useThemeStore';

export const NAV_ITEMS = [
  { id: '/fichas', label: 'Fichas' },
  { id: '/templates', label: 'Modelos' },
  { id: '/templates/builder', label: 'Builder' },
] as const;

export function getActiveNavPath(pathname: string): string | null {
  return NAV_ITEMS.reduce<string | null>((best, link) => {
    const matches = pathname === link.id || pathname.startsWith(`${link.id}/`);
    if (matches && link.id.length > (best?.length ?? 0)) return link.id;
    return best;
  }, null);
}

export function useNavActions() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useThemeStore();
  const logout = useAuthStore((s) => s.logout);

  const activeMatch = getActiveNavPath(pathname);

  const isSystemLight =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches;
  const isCurrentlyLight =
    theme === 'light' || (theme === 'system' && isSystemLight);

  const toggleTheme = () => {
    setTheme(isCurrentlyLight ? 'dark' : 'light');
  };

  const themeTitle =
    theme === 'system'
      ? `Tema atual: ${isCurrentlyLight ? 'Claro' : 'Escuro'} (Sistema)`
      : `Tema atual: ${theme === 'light' ? 'Claro' : 'Escuro'}`;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return {
    activeMatch,
    navigate,
    isCurrentlyLight,
    toggleTheme,
    themeTitle,
    handleLogout,
  };
}
