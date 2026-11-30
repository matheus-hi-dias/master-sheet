import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Dices, X } from 'lucide-react';
import {
  NUMERIC_FIELD_TYPES,
  SYSTEM_LABELS,
  collectFields,
  issueMessageKey,
  structureDefaultValues,
  type SheetData,
  type SheetDetail,
  type TemplateStructure,
  type UpdateSheetPayload,
} from '@master-sheet/contracts';
import {
  collectRollableAttributes,
  type RollableAttribute,
} from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
import { Button } from '@master-sheet/ui/button';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError, translate } from '../../../lib/i18n/pt-BR';
import { DynamicFormMapper } from '../components/DynamicFormMapper';
import type { SheetFormValues } from '../types/sheet.types';

interface RollResult {
  attribute: RollableAttribute;
  d20: number;
  total: number;
}

function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function normalizeEditableValues(
  structure: TemplateStructure,
  values: SheetFormValues,
): SheetData {
  const normalized: SheetData = {};

  for (const field of collectFields(structure)) {
    if (field.type === 'formula') continue;
    if (!Object.prototype.hasOwnProperty.call(values, field.id)) continue;

    const raw = values[field.id];
    if (raw === undefined) continue;

    if (NUMERIC_FIELD_TYPES.includes(field.type)) {
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (trimmed === '') continue;
        const parsed = Number(trimmed);
        normalized[field.id] = Number.isFinite(parsed) ? parsed : raw;
        continue;
      }
    }

    normalized[field.id] = raw;
  }

  return normalized;
}

export function SheetEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [characterOverride, setCharacterOverride] = useState<string | null>(
    null,
  );
  const [editedValues, setEditedValues] = useState<SheetData | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>(
    'saved',
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [diceOpen, setDiceOpen] = useState(false);
  const [lastRoll, setLastRoll] = useState<RollResult | null>(null);

  const lastValuesJsonRef = useRef<string>('');
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    data: sheet,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['sheet', id],
    enabled: Boolean(id),
    queryFn: () => apiClient.sheets.detail(id!),
  });

  const seededValues = useMemo(
    () =>
      sheet ? structureDefaultValues(sheet.template.structure, sheet.data) : {},
    [sheet],
  );
  const baselineJson = useMemo(
    () => JSON.stringify(seededValues),
    [seededValues],
  );
  const liveValues = editedValues ?? seededValues;
  const characterDraft = characterOverride ?? sheet?.character ?? '';

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current) {
        clearTimeout(pendingTimerRef.current);
      }
    };
  }, []);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateSheetPayload) =>
      apiClient.sheets.update(id!, payload),
    onMutate: async (payload) => {
      setSaveStatus('saving');
      setValidationError(null);
      await queryClient.cancelQueries({ queryKey: ['sheet', id] });
      const previous = queryClient.getQueryData<SheetDetail>(['sheet', id]);

      if (previous) {
        queryClient.setQueryData<SheetDetail>(['sheet', id], {
          ...previous,
          ...(payload.character !== undefined
            ? { character: payload.character }
            : {}),
          ...(payload.data !== undefined
            ? { data: { ...previous.data, ...payload.data } }
            : {}),
        });
      }

      return { previous };
    },
    onSuccess: (updated) => {
      lastValuesJsonRef.current = '';
      queryClient.setQueryData(['sheet', id], updated);
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
      setCharacterOverride(null);
      setEditedValues(null);
      setSaveStatus('saved');
    },
    onError: (err, _payload, context) => {
      setSaveStatus('error');
      if (context?.previous) {
        lastValuesJsonRef.current = '';
        queryClient.setQueryData(['sheet', id], context.previous);
        setCharacterOverride(null);
        setEditedValues(null);
        setFormRevision((rev) => rev + 1);
      }
      toast.error(formatApiError(err, 'Failed to save character sheet'));
    },
  });

  const handleFormChange = (values: SheetFormValues) => {
    if (!sheet) return;

    const normalized = normalizeEditableValues(
      sheet.template.structure,
      values,
    );
    const nextJson = JSON.stringify(normalized);
    if (nextJson === lastValuesJsonRef.current) {
      return;
    }
    lastValuesJsonRef.current = nextJson;

    if (nextJson === baselineJson) {
      return;
    }

    setEditedValues(normalized);

    const validation = validateSheetData(sheet.template.structure, normalized);
    if (!validation.ok) {
      setSaveStatus('error');
      setValidationError(
        validation.issues
          .map((item) => translate(issueMessageKey(item.code)))
          .join(' • '),
      );
      return;
    }

    setValidationError(null);
    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
    }

    pendingTimerRef.current = setTimeout(() => {
      updateMutation.mutate({ data: validation.data });
    }, 500);
  };

  const commitCharacterName = () => {
    if (!sheet) return;
    const trimmed = characterDraft.trim();
    if (!trimmed || trimmed === sheet.character) {
      setCharacterOverride(null);
      return;
    }
    updateMutation.mutate({ character: trimmed });
  };

  const rollableAttributes = useMemo(
    () =>
      collectRollableAttributes(
        sheet?.template.structure,
        liveValues,
        sheet?.computed,
      ),
    [sheet?.template.structure, sheet?.computed, liveValues],
  );

  const handleRoll = (attribute: RollableAttribute) => {
    const d20 = rollD20();
    setLastRoll({ attribute, d20, total: d20 + attribute.value });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <div className="w-8 h-8 rounded-full border-4 border-gold border-t-transparent animate-spin" />
      </div>
    );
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

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 animate-fade-in">
      <header className="bg-bg-panel border border-border rounded-card p-4 mb-6 flex flex-wrap items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/fichas')}>
          <ArrowLeft size={14} /> Fichas
        </Button>

        <div className="flex-1 min-w-[200px]">
          <input
            aria-label="Character name"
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
            className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
              saveStatus === 'saving'
                ? 'border-warning/40 text-warning bg-warning/10'
                : saveStatus === 'error'
                  ? 'border-danger/40 text-danger bg-danger/10'
                  : 'border-success/40 text-success bg-success/10'
            }`}
          >
            {saveStatus === 'saving'
              ? 'Salvando…'
              : saveStatus === 'error'
                ? 'Erro ao salvar'
                : 'Salvo'}
          </span>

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
        />
      </div>

      {diceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Roll"
        >
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDiceOpen(false)}
          />
          <div className="relative w-full max-w-md bg-bg-panel border border-gold/40 rounded-card p-6 shadow-card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-base text-gold uppercase tracking-widest flex items-center gap-2">
                <Dices size={18} /> Quick Roll
              </h2>
              <button
                type="button"
                aria-label="Close Quick Roll"
                onClick={() => setDiceOpen(false)}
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
                  d20 ({lastRoll.d20}){' '}
                  {lastRoll.attribute.value >= 0 ? '+' : ''}
                  {lastRoll.attribute.value}
                </p>
              </div>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {rollableAttributes.map((attr) => (
                <button
                  key={attr.id}
                  type="button"
                  onClick={() => handleRoll(attr)}
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-card border border-border bg-bg-card hover:border-gold/60 transition-colors cursor-pointer"
                >
                  <span className="text-sm font-semibold text-text-main">
                    {attr.label}
                  </span>
                  <span className="text-xs font-bold text-gold bg-gold/10 border border-gold/30 px-2.5 py-0.5 rounded-full tabular-nums">
                    {attr.value >= 0 ? '+' : ''}
                    {attr.value}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
