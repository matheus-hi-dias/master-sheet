import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError } from '../../../lib/i18n/pt-BR';

export function useForkTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiClient.templates.fork(id),
    onSuccess: (forked) => {
      toast.success(`"${forked.name}" duplicated into My Templates`);
      queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: (error: unknown) => {
      toast.error(formatApiError(error, 'Failed to duplicate template'));
    },
  });
}
