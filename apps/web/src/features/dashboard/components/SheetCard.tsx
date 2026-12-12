import { Copy, ExternalLink, Trash2 } from 'lucide-react';
import { SYSTEM_LABELS, type SheetSummary } from '@master-sheet/contracts';
import { Button } from '@master-sheet/ui/button';

interface SheetCardProps {
  sheet: SheetSummary;
  isDuplicating: boolean;
  isDeleting: boolean;
  onOpen: (id: string) => void;
  onDuplicate: (sheet: SheetSummary) => void;
  onDelete: (sheet: SheetSummary) => void;
}

export function SheetCard({
  sheet,
  isDuplicating,
  isDeleting,
  onOpen,
  onDuplicate,
  onDelete,
}: SheetCardProps) {
  const systemKey = sheet.template?.system ?? 'custom';
  const systemLabel = SYSTEM_LABELS[systemKey] ?? systemKey;

  return (
    <article className="relative isolate bg-bg-card border border-border rounded-card p-5 flex flex-col justify-between gap-4 hover:border-gold/50 transition-colors">
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <button
            type="button"
            onClick={() => onOpen(sheet.id)}
            className="text-left font-display font-bold text-lg text-gold hover:underline cursor-pointer"
          >
            {sheet.character}
          </button>
          <span className="shrink-0 bg-gold/10 border border-gold/30 text-gold text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
            {systemLabel}
          </span>
        </div>
        <p className="text-xs text-text-muted">
          Template: {sheet.template?.name ?? 'Customizado'}
        </p>
        <p className="text-[11px] text-text-muted mt-1">
          Atualizado em {new Date(sheet.updatedAt).toLocaleDateString()}
        </p>
      </div>

      <div className="flex items-center gap-2 pt-3 border-t border-border">
        <Button
          variant="gold"
          size="sm"
          className="flex-1"
          onClick={() => onOpen(sheet.id)}
        >
          <ExternalLink size={13} /> Abrir
        </Button>
        <Button
          variant="ghost"
          size="sm"
          accessibilityLabel={`Duplicar ${sheet.character}`}
          disabled={isDuplicating}
          onClick={() => onDuplicate(sheet)}
        >
          <Copy size={13} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          accessibilityLabel={`Excluir ${sheet.character}`}
          disabled={isDeleting}
          onClick={() => onDelete(sheet)}
        >
          <Trash2 size={13} className="text-danger" />
        </Button>
      </div>
    </article>
  );
}
