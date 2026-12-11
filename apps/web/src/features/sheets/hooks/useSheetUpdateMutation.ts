import type { MutableRefObject } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { SheetDetail, UpdateSheetPayload } from '@master-sheet/contracts';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError } from '../../../lib/i18n/pt-BR';

export type SaveStatus = 'saved' | 'saving' | 'error';

interface UseSheetUpdateMutationOptions {
  id: string | undefined;
  lastValuesJsonRef: MutableRefObject<string>;
  inFlightDataJsonRef: MutableRefObject<string | null>;
  hasPendingSave: () => boolean;
  setSaveStatus: (status: SaveStatus) => void;
  setValidationError: (msg: string | null) => void;
  clearValidation: () => void;
  onDataAck: () => void;
  onCharacterAck: (savedCharacter: string) => void;
  onRollback: () => void;
}

export function useSheetUpdateMutation({
  id,
  lastValuesJsonRef,
  inFlightDataJsonRef,
  hasPendingSave,
  setSaveStatus,
  setValidationError,
  clearValidation,
  onDataAck,
  onCharacterAck,
  onRollback,
}: UseSheetUpdateMutationOptions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSheetPayload) => {
      if (!id) {
        return Promise.reject(new Error('ID da ficha ausente'));
      }
      return apiClient.sheets.update(id, payload);
    },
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
        onCharacterAck(payload.character);
      }
      if (payload.data !== undefined) {
        const shouldResetDraft =
          lastValuesJsonRef.current === inFlightDataJsonRef.current;
        inFlightDataJsonRef.current = null;
        if (shouldResetDraft) {
          onDataAck();
        }
      }
      if (!hasPendingSave()) {
        setSaveStatus('saved');
      }
    },
    onError: (err, payload, context) => {
      setSaveStatus('error');
      if (payload.data !== undefined) {
        inFlightDataJsonRef.current = null;
      }
      if (context?.previous) {
        queryClient.setQueryData(['sheet', id], context.previous);
        clearValidation();
        onRollback();
      }
      toast.error(formatApiError(err, 'Falha ao salvar ficha'));
    },
  });
}
