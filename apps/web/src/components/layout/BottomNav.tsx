import { FileText, FolderOpen, LogOut, Moon, Sun, Wrench } from 'lucide-react';
import { NAV_ITEMS, useNavActions } from '../../hooks/useNavActions';

const NAV_ICONS: Record<(typeof NAV_ITEMS)[number]['id'], React.ReactNode> = {
  '/fichas': <FileText size={20} />,
  '/templates': <FolderOpen size={20} />,
  '/templates/builder': <Wrench size={20} />,
};

const navItemClass =
  'flex-1 flex flex-col items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.05em] cursor-pointer bg-transparent border-none transition-all duration-200';

export function BottomNav() {
  const {
    activeMatch,
    navigate,
    isCurrentlyLight,
    toggleTheme,
    themeTitle,
    handleLogout,
  } = useNavActions();

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-bg-panel border-t border-border z-[100] flex">
      {NAV_ITEMS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => navigate(l.id)}
          className={`${navItemClass} ${
            activeMatch === l.id ? 'text-gold' : 'text-text-muted'
          }`}
        >
          <span className="flex items-center justify-center">
            {NAV_ICONS[l.id]}
          </span>
          {l.label}
        </button>
      ))}
      <button
        type="button"
        onClick={toggleTheme}
        title={themeTitle}
        aria-label={`Tema (${themeTitle})`}
        className={`${navItemClass} text-text-muted hover:text-gold`}
      >
        <span className="flex items-center justify-center">
          {isCurrentlyLight ? <Sun size={20} /> : <Moon size={20} />}
        </span>
        Tema
      </button>
      <button
        type="button"
        onClick={() => void handleLogout()}
        aria-label="Sair"
        className={`${navItemClass} text-text-muted hover:text-danger`}
      >
        <span className="flex items-center justify-center">
          <LogOut size={20} />
        </span>
        Sair
      </button>
    </nav>
  );
}
