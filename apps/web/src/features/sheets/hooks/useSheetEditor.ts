import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  NUMERIC_FIELD_TYPES,
  collectFields,
  issueMessageKey,
  structureDefaultValues,
  type SheetData,
  type TemplateStructure,
  type ValidationIssue,
} from '@master-sheet/contracts';
import {
  collectRollableAttributes,
  stripFormulaKeys,
  type RollableAttribute,
} from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
import { apiClient } from '../../../lib/apiClient';
import { translate } from '../../../lib/i18n/pt-BR';
import { webOfflineQueue } from '../../../lib/offlineQueue';
import type { SheetFormValues } from '../types/sheet.types';
import {
  type SaveStatus,
  useSheetUpdateMutation,
} from './useSheetUpdateMutation';

export type { SaveStatus };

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

function buildValidationFeedback(issues: ValidationIssue[]) {
  const fieldErrors: Record<string, string> = {};
  const messages: string[] = [];

  for (const item of issues) {
    const message = translate(issueMessageKey(item.code));
    const pathText = item.path.join('.');
    if (item.path.length > 0 && !fieldErrors[String(item.path[0])]) {
      fieldErrors[String(item.path[0])] = message;
    }
    messages.push(pathText ? `${pathText}: ${message}` : message);
  }

  return { fieldErrors, summary: messages.join(' • ') };
}

export function useSheetEditor(id: string | undefined) {
  const [characterState, setCharacterState] = useState<{
    sheetId: string | undefined;
    value: string | null;
  }>({ sheetId: id, value: null });
  const [editedState, setEditedState] = useState<{
    sheetId: string | undefined;
    value: SheetData | null;
  }>({ sheetId: id, value: null });
  const [formRevision, setFormRevision] = useState(0);
  const [saveStatusState, setSaveStatusState] = useState<{
    sheetId: string | undefined;
    value: SaveStatus;
  }>({ sheetId: id, value: 'saved' });
  const [errorState, setErrorState] = useState<{
    sheetId: string | undefined;
    validationError: string | null;
    fieldErrors: Record<string, string>;
  }>({ sheetId: id, validationError: null, fieldErrors: {} });

  const characterOverride =
    characterState.sheetId === id ? characterState.value : null;
  const editedValues = editedState.sheetId === id ? editedState.value : null;
  const saveStatus =
    saveStatusState.sheetId === id ? saveStatusState.value : 'saved';
  const validationError =
    errorState.sheetId === id ? errorState.validationError : null;
  const fieldErrors = useMemo(
    () => (errorState.sheetId === id ? errorState.fieldErrors : {}),
    [errorState, id],
  );

  const setCharacterOverride = useCallback(
    (next: string | null | ((curr: string | null) => string | null)) => {
      setCharacterState((prev) => {
        const currentValue = prev.sheetId === id ? prev.value : null;
        return {
          sheetId: id,
          value: typeof next === 'function' ? next(currentValue) : next,
        };
      });
    },
    [id],
  );

  const setEditedValues = useCallback(
    (next: SheetData | null) => {
      setEditedState({ sheetId: id, value: next });
    },
    [id],
  );

  const setSaveStatus = useCallback(
    (next: SaveStatus) => {
      setSaveStatusState({ sheetId: id, value: next });
    },
    [id],
  );

  const setValidationError = useCallback(
    (msg: string | null) => {
      setErrorState((prev) => ({
        sheetId: id,
        validationError: msg,
        fieldErrors: prev.sheetId === id ? prev.fieldErrors : {},
      }));
    },
    [id],
  );

  const setFieldErrors = useCallback(
    (next: Record<string, string>) => {
      setErrorState((prev) => ({
        sheetId: id,
        validationError: prev.sheetId === id ? prev.validationError : null,
        fieldErrors: next,
      }));
    },
    [id],
  );

  const queryClient = useQueryClient();
  const lastValuesJsonRef = useRef<string>('');
  const inFlightDataJsonRef = useRef<string | null>(null);
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<{ sheetId: string; data: SheetData } | null>(
    null,
  );

  const {
    data: sheet,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['sheet', id],
    enabled: Boolean(id),
    queryFn: () => {
      if (!id) {
        return Promise.reject(new Error('ID da ficha ausente'));
      }
      return apiClient.sheets.detail(id);
    },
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

  const clearValidation = useCallback(() => {
    setErrorState({
      sheetId: id,
      validationError: null,
      fieldErrors: {},
    });
  }, [id]);

  const flushPendingSave = useCallback(() => {
    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    const pending = pendingPayloadRef.current;
    if (!pending) return;
    pendingPayloadRef.current = null;
    void webOfflineQueue
      .enqueueSheetUpdate(pending.sheetId, { data: pending.data })
      .then((outcome) => {
        if (outcome.status === 'synced') {
          queryClient.setQueryData(['sheet', pending.sheetId], outcome.sheet);
          void queryClient.invalidateQueries({ queryKey: ['sheets'] });
        }
      })
      .catch(() => {
        // Best-effort flush on navigation/unmount.
      });
  }, [queryClient]);

  useEffect(() => {
    lastValuesJsonRef.current = '';
    inFlightDataJsonRef.current = null;

    return () => {
      flushPendingSave();
    };
  }, [id, flushPendingSave]);

  useEffect(() => {
    if (!id) return;
    const unsubReconciled = webOfflineQueue.onReconciled(
      ({ mutation, result }) => {
        if (mutation.resourceId !== id) return;
        queryClient.setQueryData(['sheet', id], result);
        void queryClient.invalidateQueries({ queryKey: ['sheets'] });
        if (
          pendingTimerRef.current === null &&
          inFlightDataJsonRef.current === null
        ) {
          lastValuesJsonRef.current = '';
          setEditedValues(null);
          setCharacterOverride(null);
          clearValidation();
          setSaveStatus('saved');
        }
      },
    );
    const unsubRejected = webOfflineQueue.onRejected(({ mutation }) => {
      if (mutation.resourceId !== id) return;
      lastValuesJsonRef.current = '';
      inFlightDataJsonRef.current = null;
      setCharacterOverride(null);
      setEditedValues(null);
      clearValidation();
      setSaveStatus('error');
      setFormRevision((rev) => rev + 1);
    });
    return () => {
      unsubReconciled();
      unsubRejected();
    };
  }, [
    id,
    queryClient,
    setEditedValues,
    setCharacterOverride,
    clearValidation,
    setSaveStatus,
  ]);

  const updateMutation = useSheetUpdateMutation({
    id,
    lastValuesJsonRef,
    inFlightDataJsonRef,
    hasPendingSave: () => pendingTimerRef.current !== null,
    setSaveStatus,
    setValidationError,
    clearValidation,
    onDataAck: () => {
      lastValuesJsonRef.current = '';
      setEditedValues(null);
    },
    onCharacterAck: (savedCharacter) => {
      setCharacterOverride((curr) =>
        curr === null || curr.trim() === savedCharacter ? null : curr,
      );
    },
    onRollback: () => {
      lastValuesJsonRef.current = '';
      setCharacterOverride(null);
      setEditedValues(null);
      setFormRevision((rev) => rev + 1);
    },
  });

  const handleFormChange = (values: SheetFormValues) => {
    if (!sheet) return;

    const normalized = normalizeEditableValues(
      sheet.template.structure,
      values,
    );
    const nextJson = JSON.stringify(normalized);
    const wasEditing = lastValuesJsonRef.current !== '';
    if (nextJson === lastValuesJsonRef.current) {
      return;
    }
    lastValuesJsonRef.current = nextJson;

    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    pendingPayloadRef.current = null;

    if (
      nextJson === baselineJson &&
      inFlightDataJsonRef.current === null &&
      !updateMutation.isPending
    ) {
      setEditedValues(null);
      clearValidation();
      if (wasEditing) {
        setSaveStatus('saved');
      }
      return;
    }

    setEditedValues(normalized);

    const validation = validateSheetData(sheet.template.structure, normalized);
    if (!validation.ok) {
      const feedback = buildValidationFeedback(validation.issues);
      setSaveStatus('error');
      setFieldErrors(feedback.fieldErrors);
      setValidationError(feedback.summary);
      return;
    }

    clearValidation();
    if (!id) return;
    setSaveStatus('saving');
    pendingPayloadRef.current = { sheetId: id, data: validation.data };
    pendingTimerRef.current = setTimeout(() => {
      pendingTimerRef.current = null;
      pendingPayloadRef.current = null;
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

  const retrySync = useCallback(() => {
    void webOfflineQueue.retryNow();
  }, []);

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
    retrySync,
  };
}
