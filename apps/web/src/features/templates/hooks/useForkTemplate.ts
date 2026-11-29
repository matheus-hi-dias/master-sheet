import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '../../../lib/apiClient';

export function useForkTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiClient.templates.fork(id),
    onSuccess: (forked) => {
      toast.success(`"${forked.name}" duplicated into My Templates`);
      queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to duplicate template');
    },
  });
}
