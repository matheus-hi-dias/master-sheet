import React from 'react';
import { Tag } from '@master-sheet/ui/tag';
import { Button } from '@master-sheet/ui/button';
import { FileText, Copy, Pencil, Trash2 } from 'lucide-react';
import { SYSTEM_LABELS } from '@master-sheet/contracts';

export interface TemplateData {
  id: string;
  name: string;
  desc: string;
  iconNode?: React.ReactNode;
  official: boolean;
  creator: string;
  tags: string[];
  system: string;
}

export interface TemplateCardProps {
  tmpl: TemplateData;
  mode: 'gallery' | 'mine';
  isUsing?: boolean;
  isForking?: boolean;
  isDeleting?: boolean;
  onUse?: () => void;
  onDetail: () => void;
  onFork?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function TemplateCard({
  tmpl,
  mode,
  isUsing = false,
  isForking = false,
  isDeleting = false,
  onUse,
  onDetail,
  onFork,
  onEdit,
  onDelete,
}: TemplateCardProps) {
  const systemLabel = SYSTEM_LABELS[tmpl.system] ?? tmpl.system;

  return (
    <div className="relative isolate group bg-bg-panel border border-border rounded-card overflow-hidden transition-all duration-200 hover:border-[rgba(212,175,55,0.4)] hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(0,0,0,0.3)] animate-fade-in flex flex-col h-full">
      <div className="h-20 flex items-center justify-center relative overflow-hidden bg-[linear-gradient(135deg,rgba(212,175,55,0.05),rgba(212,175,55,0.12))] border-b border-border">
        <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_8px,rgba(212,175,55,0.025)_8px,rgba(212,175,55,0.025)_9px)]" />
        <span className="relative z-10 flex items-center justify-center text-gold">
          {tmpl.iconNode || <FileText size={32} />}
        </span>

        {mode === 'gallery' ? (
          onFork && (
            <button
              type="button"
              title="Duplicate template"
              aria-label="Duplicate template"
              disabled={isForking}
              onClick={onFork}
              className="absolute top-2 right-2 z-20 p-1.5 rounded-md bg-bg-card/80 border border-border text-text-muted hover:text-gold hover:border-gold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Copy size={13} />
            </button>
          )
        ) : (
          <div className="absolute top-2 right-2 z-20 flex gap-1">
            {onEdit && (
              <button
                type="button"
                title="Edit template"
                aria-label="Edit template"
                onClick={onEdit}
                className="p-1.5 rounded-md bg-bg-card/80 border border-border text-text-muted hover:text-gold hover:border-gold transition-colors cursor-pointer"
              >
                <Pencil size={13} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                title="Delete template"
                aria-label="Delete template"
                disabled={isDeleting}
                onClick={onDelete}
                className="p-1.5 rounded-md bg-bg-card/80 border border-border text-text-muted hover:text-danger hover:border-danger transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col">
        <p className="font-display text-[15px] font-bold text-text-main">
          {tmpl.name}
        </p>
        <p className="text-[12px] text-text-muted mt-1 leading-relaxed flex-1">
          {tmpl.desc}
        </p>

        <div className="mt-2.5 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 bg-[rgba(212,175,55,0.1)] border border-[rgba(212,175,55,0.3)] text-gold text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded">
            {systemLabel}
          </span>
          {tmpl.official && (
            <span className="inline-flex items-center gap-1 bg-[rgba(212,175,55,0.1)] border border-[rgba(212,175,55,0.3)] text-gold text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded">
              ✦ Oficial
            </span>
          )}
          {!tmpl.official && (
            <span className="text-[11px] text-text-muted">
              por {tmpl.creator}
            </span>
          )}
        </div>

        {tmpl.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {tmpl.tags.map((t) => (
              <Tag key={t} variant="display">
                {t}
              </Tag>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-1.5 px-4 py-3 border-t border-border">
        <Button
          variant="gold"
          size="sm"
          onClick={onUse}
          className="flex-1"
          disabled={!onUse || isUsing}
        >
          Usar Modelo
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onDetail}
          className="flex-1"
        >
          Ver Detalhes
        </Button>
      </div>
    </div>
  );
}
