import { GemLogo } from '@master-sheet/ui/gem-logo';
import { LogOut, Sun, Moon, FileText, FolderOpen, Wrench } from 'lucide-react';
import { NAV_ITEMS, useNavActions } from '../../hooks/useNavActions';

const NAV_ICONS: Record<(typeof NAV_ITEMS)[number]['id'], React.ReactNode> = {
  '/fichas': <FileText size={18} />,
  '/templates': <FolderOpen size={18} />,
  '/templates/builder': <Wrench size={18} />,
};

export function Sidebar() {
  const {
    activeMatch,
    navigate,
    isCurrentlyLight,
    toggleTheme,
    themeTitle,
    handleLogout,
  } = useNavActions();

  const userInitial = 'M';
  const userName = 'Aventureiro';

  return (
    <nav className="hidden lg:flex flex-col fixed top-0 left-0 bottom-0 w-[220px] bg-bg-panel border-r border-border z-[100]">
      {/* Logo */}
      <div className="px-5 pt-6 pb-5 border-b border-border">
        <GemLogo size={32} />
        <p className="font-display font-black text-[18px] text-gold tracking-[0.08em] mt-2 leading-none">
          Master-Sheet
        </p>
        <p className="text-[10px] text-text-muted tracking-[0.2em] uppercase mt-1">
          RPG Platform
        </p>
      </div>

      {/* Links */}
      <div className="flex-1 flex flex-col gap-1 px-3 py-4">
        {NAV_ITEMS.map((l) => (
          <button
            key={l.id}
            onClick={() => navigate(l.id)}
            className={
              'flex items-center gap-2.5 px-3 py-2.5 rounded-card ' +
              'text-[13px] font-bold uppercase tracking-[0.05em] border transition-all duration-200 ' +
              'cursor-pointer ' +
              (activeMatch === l.id
                ? 'text-gold bg-gold-tint border-gold/20'
                : 'text-text-muted border-transparent hover:text-text-main hover:bg-bg-card')
            }
          >
            <span className="flex items-center justify-center">
              {NAV_ICONS[l.id]}
            </span>
            {l.label}
          </button>
        ))}
      </div>

      {/* Profile */}
      <div className="flex flex-col px-3 py-4 border-t border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-[34px] h-[34px] rounded-full bg-gradient-to-br from-gold-dim to-gold border-2 border-gold flex items-center justify-center font-display font-bold text-[14px] text-on-gold shrink-0">
            {userInitial}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-bold text-text-main truncate">
              {userName}
            </p>
            <p className="text-[10px] text-text-muted uppercase tracking-[0.1em] truncate">
              Player
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={themeTitle}
            aria-label={themeTitle}
            className="bg-transparent border border-border rounded-card px-2 py-1.5 text-text-muted text-sm cursor-pointer transition-all duration-200 hover:text-gold hover:border-gold flex items-center justify-center"
          >
            {isCurrentlyLight ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-3 flex items-center justify-center gap-2 w-full py-1.5 px-2 bg-transparent border border-border rounded-card text-text-muted text-[11px] font-bold uppercase tracking-[0.05em] cursor-pointer transition-all duration-200 hover:text-danger hover:border-danger hover:bg-danger/10"
        >
          <LogOut size={14} />
          Sair
        </button>
      </div>
    </nav>
  );
}
