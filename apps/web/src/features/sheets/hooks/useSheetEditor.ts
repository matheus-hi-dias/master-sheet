import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  NUMERIC_FIELD_TYPES,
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
  stripFormulaKeys,
  type RollableAttribute,
} from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError, translate } from '../../../lib/i18n/pt-BR';
import type { SheetFormValues } from '../types/sheet.types';

export type SaveStatus = 'saved' | 'saving' | 'error';

function normalizeEditableValues(
  structure: TemplateStructure,
  values: SheetFormValues,
): SheetData {
  const stripped = stripFormulaKeys(values as SheetData, structure);
  const fieldById = new Map(
    collectFields(structure).map((field) => [field.id, field]),
  );
  const normalized: SheetData = {};

  for (const [key, raw] of Object.entries(stripped)) {
    const field = fieldById.get(key);
    if (!field || raw === undefined) continue;

    if (NUMERIC_FIELD_TYPES.includes(field.type) && typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed === '') continue;
      const parsed = Number(trimmed);
      normalized[key] = Number.isFinite(parsed) ? parsed : raw;
      continue;
    }

    normalized[key] = raw;
  }

  return normalized;
}

export function useSheetEditor(id: string | undefined) {
  const queryClient = useQueryClient();

  const [characterOverride, setCharacterOverride] = useState<string | null>(
    null,
  );
  const [editedValues, setEditedValues] = useState<SheetData | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const lastValuesJsonRef = useRef<string>('');
  const inFlightDataJsonRef = useRef<string | null>(null);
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
    onSuccess: (updated, payload) => {
      queryClient.setQueryData(['sheet', id], updated);
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
      if (payload.character !== undefined) {
        setCharacterOverride((curr) =>
          curr === null || curr.trim() === payload.character ? null : curr,
        );
      }
      if (
        payload.data !== undefined &&
        lastValuesJsonRef.current === inFlightDataJsonRef.current
      ) {
        lastValuesJsonRef.current = '';
        setEditedValues(null);
      }
      if (payload.data !== undefined) {
        inFlightDataJsonRef.current = null;
      }
      setSaveStatus('saved');
    },
    onError: (err, payload, context) => {
      setSaveStatus('error');
      if (payload.data !== undefined) {
        inFlightDataJsonRef.current = null;
      }
      if (context?.previous) {
        lastValuesJsonRef.current = '';
        queryClient.setQueryData(['sheet', id], context.previous);
        setCharacterOverride(null);
        setEditedValues(null);
        setFieldErrors({});
        setValidationError(null);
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

    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }

    if (nextJson === baselineJson) {
      setEditedValues(null);
      setFieldErrors({});
      setValidationError(null);
      return;
    }

    setEditedValues(normalized);

    const validation = validateSheetData(sheet.template.structure, normalized);
    if (!validation.ok) {
      setSaveStatus('error');
      const nextFieldErrors: Record<string, string> = {};
      const messages: string[] = [];

      for (const item of validation.issues) {
        const message = translate(issueMessageKey(item.code));
        const pathText = item.path.join('.');
        if (item.path.length > 0 && !nextFieldErrors[String(item.path[0])]) {
          nextFieldErrors[String(item.path[0])] = message;
        }
        messages.push(pathText ? `${pathText}: ${message}` : message);
      }

      setFieldErrors(nextFieldErrors);
      setValidationError(messages.join(' • '));
      return;
    }

    setFieldErrors({});
    setValidationError(null);
    pendingTimerRef.current = setTimeout(() => {
      pendingTimerRef.current = null;
      inFlightDataJsonRef.current = nextJson;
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

  const rollableAttributes: RollableAttribute[] = useMemo(
    () =>
      collectRollableAttributes(
        sheet?.template.structure,
        liveValues,
        editedValues ? undefined : sheet?.computed,
      ),
    [sheet?.template.structure, sheet?.computed, liveValues, editedValues],
  );

  return {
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
  };
}
