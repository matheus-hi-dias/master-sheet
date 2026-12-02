import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
    setFieldErrors({});
    setValidationError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current) {
        clearTimeout(pendingTimerRef.current);
      }
    };
  }, []);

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
