import { useEffect, useRef, type MutableRefObject } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { EnqueueSheetUpdateResult } from '@master-sheet/api-client';
import type { SheetDetail, UpdateSheetPayload } from '@master-sheet/contracts';
import { formatApiError } from '../../../lib/i18n/pt-BR';
import { webOfflineQueue } from '../../../lib/offlineQueue';

export type SaveStatus = 'saved' | 'saving' | 'queued' | 'error';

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
  const currentIdRef = useRef(id);

  useEffect(() => {
    currentIdRef.current = id;
  }, [id]);

  return useMutation({
    mutationFn: (
      payload: UpdateSheetPayload,
    ): Promise<EnqueueSheetUpdateResult> => {
      if (!id) {
        return Promise.reject(new Error('ID da ficha ausente'));
      }
      return webOfflineQueue.enqueueSheetUpdate(id, payload);
    },
    onMutate: async (payload) => {
      const targetId = id;
      setSaveStatus('saving');
      setValidationError(null);
      await queryClient.cancelQueries({ queryKey: ['sheet', targetId] });
      const previous = queryClient.getQueryData<SheetDetail>([
        'sheet',
        targetId,
      ]);

      if (previous) {
        queryClient.setQueryData<SheetDetail>(['sheet', targetId], {
          ...previous,
          ...(payload.character !== undefined
            ? { character: payload.character }
            : {}),
          ...(payload.data !== undefined
            ? { data: { ...previous.data, ...payload.data } }
            : {}),
        });
      }

      return { previous, targetId };
    },
    onSuccess: (outcome, payload, context) => {
      const targetId = context?.targetId ?? currentIdRef.current;
      if (outcome.status === 'synced') {
        queryClient.setQueryData(['sheet', targetId], outcome.sheet);
        void queryClient.invalidateQueries({ queryKey: ['sheets'] });
      }
      if (currentIdRef.current !== targetId) {
        return;
      }
      if (outcome.status === 'queued') {
        if (payload.data !== undefined) {
          inFlightDataJsonRef.current = null;
        }
        if (!hasPendingSave()) {
          setSaveStatus('queued');
        }
        return;
      }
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
      const targetId = context?.targetId ?? currentIdRef.current;
      if (context?.previous && targetId) {
        queryClient.setQueryData(['sheet', targetId], context.previous);
      }
      if (currentIdRef.current !== targetId) {
        return;
      }
      setSaveStatus('error');
      if (payload.data !== undefined) {
        inFlightDataJsonRef.current = null;
      }
      if (context?.previous) {
        clearValidation();
        onRollback();
      }
      toast.error(formatApiError(err, 'Falha ao salvar ficha'));
    },
  });
}
