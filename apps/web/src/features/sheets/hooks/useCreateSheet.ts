import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError } from '../../../lib/i18n/pt-BR';

interface CreateSheetSource {
  id: string;
  name: string;
}

export function useCreateSheet(onCreated?: () => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (template: CreateSheetSource) =>
      apiClient.sheets.create({
        templateId: template.id,
        character: `${template.name} Sheet`.slice(0, 120),
        data: {},
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
      toast.success(`"${created.character}" created`);
      onCreated?.();
      navigate(`/sheets/${created.id}`);
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to create character sheet'));
    },
  });
}
