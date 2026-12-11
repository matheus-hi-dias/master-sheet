import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  PaginatedResult,
  SheetSummary,
  TagFilterMode,
} from '@master-sheet/contracts';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError } from '../../../lib/i18n/pt-BR';

const PAGE_SIZE = 12;

export function useDashboardSheets(
  debouncedSearch: string,
  page: number,
  tags: string[] = [],
  tagMode: TagFilterMode = 'or',
) {
  const queryClient = useQueryClient();
  const queryKey = [
    'sheets',
    { search: debouncedSearch, page, tags, tagMode },
  ] as const;

  const listQuery = useQuery({
    queryKey,
    queryFn: () =>
      apiClient.sheets.list({
        search: debouncedSearch || undefined,
        ...(tags.length > 0 ? { tags, tagMode } : {}),
        page,
        limit: PAGE_SIZE,
      }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (sheet: SheetSummary) =>
      apiClient.sheets.create({
        templateId: sheet.templateId,
        character: `${sheet.character} (Cópia)`.slice(0, 120),
        data: sheet.data,
      }),
    onSuccess: (created) => {
      toast.success(`"${created.character}" duplicada`);
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Falha ao duplicar ficha'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.sheets.remove(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['sheets'] });
      const previous =
        queryClient.getQueryData<PaginatedResult<SheetSummary>>(queryKey);

      if (previous) {
        queryClient.setQueryData<PaginatedResult<SheetSummary>>(queryKey, {
          ...previous,
          data: previous.data.filter((item) => item.id !== id),
          meta: {
            ...previous.meta,
            total: Math.max(0, previous.meta.total - 1),
          },
        });
      }

      return { previous };
    },
    onError: (err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error(formatApiError(err, 'Falha ao excluir ficha'));
    },
    onSuccess: () => {
      toast.success('Ficha excluída');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
    },
  });

  const handleDelete = (sheet: SheetSummary) => {
    if (
      !window.confirm(
        `Excluir "${sheet.character}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    deleteMutation.mutate(sheet.id);
  };

  return {
    listQuery,
    duplicateMutation,
    deleteMutation,
    handleDelete,
  };
}
