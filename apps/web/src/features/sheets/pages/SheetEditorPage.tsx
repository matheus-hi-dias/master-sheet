import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Dices, RefreshCw } from 'lucide-react';
import { SYSTEM_LABELS } from '@master-sheet/contracts';
import type { RollableAttribute } from '@master-sheet/sheet-engine/formula';
import { Button } from '@master-sheet/ui/button';
import { LoadingSpinner } from '../../../components/ui/LoadingSpinner';
import { useWebOfflineSnapshot } from '../../../lib/offlineQueue';
import { cn } from '../../../lib/utils';
import {
  DiceOverlayModal,
  type RollResult,
} from '../components/DiceOverlayModal';
import { DynamicFormMapper } from '../components/DynamicFormMapper';
import { type SaveStatus, useSheetEditor } from '../hooks/useSheetEditor';

const SAVE_STATUS_CONFIG: Record<
  SaveStatus,
  { label: string; className: string }
> = {
  saving: {
    label: 'Salvando…',
    className: 'border-warning/40 text-warning bg-warning/10',
  },
  queued: {
    label: 'Na fila (offline)',
    className: 'border-warning/40 text-warning bg-warning/10',
  },
  error: {
    label: 'Erro ao salvar',
    className: 'border-danger/40 text-danger bg-danger/10',
  },
  saved: {
    label: 'Salvo',
    className: 'border-success/40 text-success bg-success/10',
  },
};

function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

export function SheetEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [diceOpen, setDiceOpen] = useState(false);
  const [lastRoll, setLastRoll] = useState<RollResult | null>(null);

  const {
    sheet,
    isLoading,
    isError,
    formRevision,
    saveStatus,
    validationError,
    fieldErrors,
    characterDraft,
    setCharacterOverride,
    commitCharacterName,
    handleFormChange,
    rollableAttributes,
    retrySync,
  } = useSheetEditor(id);
  const offlineSnapshot = useWebOfflineSnapshot();

  const handleRoll = (attribute: RollableAttribute) => {
    const d20 = rollD20();
    setLastRoll({ attribute, d20, total: d20 + attribute.value });
  };

  const handleQuickRollField = (fieldId: string) => {
    const attribute = rollableAttributes.find((attr) => attr.id === fieldId);
    if (!attribute) return;
    handleRoll(attribute);
    setDiceOpen(true);
  };

  if (isLoading) {
    return <LoadingSpinner className="py-24" />;
  }

  if (isError || !sheet) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <AlertTriangle size={48} className="text-danger mx-auto mb-4" />
        <h2 className="font-display font-bold text-xl text-danger mb-2">
          Ficha não encontrada
        </h2>
        <Button variant="outline" onClick={() => navigate('/fichas')}>
          <ArrowLeft size={14} /> Voltar para Fichas
        </Button>
      </div>
    );
  }

  const systemLabel =
    SYSTEM_LABELS[sheet.template.system] ?? sheet.template.system;
  const statusDisplay = SAVE_STATUS_CONFIG[saveStatus];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 animate-fade-in">
      <header className="bg-bg-panel border border-border rounded-card p-4 mb-6 flex flex-wrap items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/fichas')}>
          <ArrowLeft size={14} /> Fichas
        </Button>

        <div className="flex-1 min-w-[200px]">
          <input
            aria-label="Nome do personagem"
            value={characterDraft}
            maxLength={120}
            onChange={(e) => setCharacterOverride(e.target.value)}
            onBlur={commitCharacterName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            className="w-full bg-transparent font-display font-bold text-2xl text-gold outline-none border-b border-transparent focus:border-gold transition-colors"
          />
          <p className="text-xs text-text-muted mt-0.5">
            {sheet.template.name} · {systemLabel}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            data-testid="save-status"
            className={cn(
              'text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border',
              statusDisplay.className,
            )}
          >
            {statusDisplay.label}
          </span>

          {(saveStatus === 'queued' ||
            (saveStatus === 'error' && offlineSnapshot.pendingCount > 0)) && (
            <Button variant="outline" size="sm" onClick={retrySync}>
              <RefreshCw size={12} /> Tentar novamente
            </Button>
          )}

          {rollableAttributes.length > 0 && (
            <Button
              variant="gold"
              size="sm"
              onClick={() => {
                setLastRoll(null);
                setDiceOpen(true);
              }}
            >
              <Dices size={14} /> Quick Roll
            </Button>
          )}
        </div>
      </header>

      {validationError && (
        <div
          role="alert"
          className="mb-4 px-4 py-3 rounded-card border border-danger/50 bg-danger/10 text-xs text-danger"
        >
          {validationError}
        </div>
      )}

      <div className="bg-bg-card border border-border rounded-card p-6">
        <DynamicFormMapper
          key={`${sheet.id}-${formRevision}`}
          structure={sheet.template.structure}
          initialValues={sheet.data}
          onChange={handleFormChange}
          fieldErrors={fieldErrors}
          onQuickRoll={handleQuickRollField}
        />
      </div>

      <DiceOverlayModal
        open={diceOpen}
        attributes={rollableAttributes}
        lastRoll={lastRoll}
        onRoll={handleRoll}
        onClose={() => setDiceOpen(false)}
      />
    </div>
  );
}
