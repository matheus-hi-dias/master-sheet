import { Dices, X } from 'lucide-react';
import type { RollableAttribute } from '@master-sheet/sheet-engine/formula';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

export interface RollResult {
  attribute: RollableAttribute;
  d20: number;
  total: number;
}

interface DiceOverlayModalProps {
  open: boolean;
  attributes: RollableAttribute[];
  lastRoll: RollResult | null;
  onRoll: (attribute: RollableAttribute) => void;
  onClose: () => void;
}

function formatModifier(value: number): string {
  return `${value >= 0 ? '+' : ''}${value}`;
}

export function DiceOverlayModal({
  open,
  attributes,
  lastRoll,
  onRoll,
  onClose,
}: DiceOverlayModalProps) {
  useEscapeKey(open, onClose);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick Roll"
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-bg-panel border border-gold/40 rounded-card p-6 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-base text-gold uppercase tracking-widest flex items-center gap-2">
            <Dices size={18} /> Quick Roll
          </h2>
          <button
            type="button"
            aria-label="Fechar Quick Roll"
            onClick={onClose}
            className="text-text-muted hover:text-text-main cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {lastRoll && (
          <div className="mb-4 p-4 rounded-card border border-gold/40 bg-gold/10 text-center animate-dice-in">
            <p className="text-xs uppercase tracking-widest text-text-muted">
              {lastRoll.attribute.label}
            </p>
            <p className="font-display font-black text-4xl text-gold my-1 tabular-nums">
              {lastRoll.total}
            </p>
            <p className="text-xs text-text-muted tabular-nums">
              d20 ({lastRoll.d20}) {formatModifier(lastRoll.attribute.value)}
            </p>
          </div>
        )}

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {attributes.map((attr) => (
            <button
              key={attr.id}
              type="button"
              onClick={() => onRoll(attr)}
              className="w-full flex items-center justify-between px-4 py-2.5 rounded-card border border-border bg-bg-card hover:border-gold/60 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-text-main">
                {attr.label}
              </span>
              <span className="text-xs font-bold text-gold bg-gold/10 border border-gold/30 px-2.5 py-0.5 rounded-full tabular-nums">
                {formatModifier(attr.value)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
