import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, ExternalLink, FileText, Search, Trash2 } from 'lucide-react';
import {
  SYSTEM_LABELS,
  type PaginatedResult,
  type SheetSummary,
} from '@master-sheet/contracts';
import { Button } from '@master-sheet/ui/button';
import { AsyncListState } from '../../../components/ui/AsyncListState';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { PaginationControls } from '../../../components/ui/PaginationControls';
import { apiClient } from '../../../lib/apiClient';
import { formatApiError } from '../../../lib/i18n/pt-BR';
import { useDebounce } from '../../templates/hooks/useDebounce';

const PAGE_SIZE = 12;

export function FichasPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 350);
  const queryKey = ['sheets', { search: debouncedSearch, page }] as const;

  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () =>
      apiClient.sheets.list({
        search: debouncedSearch || undefined,
        page,
        limit: PAGE_SIZE,
      }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (sheet: SheetSummary) =>
      apiClient.sheets.create({
        templateId: sheet.templateId,
        character: `${sheet.character} (Copy)`.slice(0, 120),
        data: sheet.data,
      }),
    onSuccess: (created) => {
      toast.success(`"${created.character}" duplicated`);
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to duplicate sheet'));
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
      toast.error(formatApiError(err, 'Failed to delete sheet'));
    },
    onSuccess: () => {
      toast.success('Sheet deleted');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['sheets'] });
    },
  });

  const handleDelete = (sheet: SheetSummary) => {
    if (
      !window.confirm(`Delete "${sheet.character}"? This cannot be undone.`)
    ) {
      return;
    }
    deleteMutation.mutate(sheet.id);
  };

  const sheets = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
      <PageHeader
        title="Fichas"
        subtitle="Bem-vindo(a) de volta, Aventureiro! Gerencie e edite seus personagens."
      >
        <Button variant="gold" onClick={() => navigate('/templates')}>
          Novo Personagem
        </Button>
      </PageHeader>

      <div className="mb-6 w-full md:w-80">
        <Input
          icon={<Search size={16} />}
          placeholder="Buscar ficha por nome..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <AsyncListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={sheets.length === 0}
        errorTitle="Erro ao carregar fichas"
        errorSubtitle="Tente novamente em instantes."
        emptyIcon={
          <FileText size={48} className="text-gold/50 mb-4 animate-pulse" />
        }
        emptyTitle="Nenhuma ficha encontrada"
        emptySubtitle={
          debouncedSearch
            ? 'Nenhuma ficha corresponde à sua busca.'
            : 'Comece explorando os templates disponíveis para criar a sua primeira ficha.'
        }
        emptyAction={
          <Button variant="gold" onClick={() => navigate('/templates')}>
            Explorar Galeria de Templates
          </Button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sheets.map((sheet) => {
            const systemKey = sheet.template?.system ?? 'custom';
            const systemLabel = SYSTEM_LABELS[systemKey] ?? systemKey;

            return (
              <article
                key={sheet.id}
                className="bg-bg-card border border-border rounded-card p-5 flex flex-col justify-between gap-4 hover:border-gold/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/sheets/${sheet.id}`)}
                      className="text-left font-display font-bold text-lg text-gold hover:underline cursor-pointer"
                    >
                      {sheet.character}
                    </button>
                    <span className="shrink-0 bg-gold/10 border border-gold/30 text-gold text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                      {systemLabel}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">
                    Template: {sheet.template?.name ?? 'Customizado'}
                  </p>
                  <p className="text-[11px] text-text-muted mt-1">
                    Atualizado em{' '}
                    {new Date(sheet.updatedAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-border">
                  <Button
                    variant="gold"
                    size="sm"
                    className="flex-1"
                    onClick={() => navigate(`/sheets/${sheet.id}`)}
                  >
                    <ExternalLink size={13} /> Abrir
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    accessibilityLabel={`Duplicate ${sheet.character}`}
                    disabled={duplicateMutation.isPending}
                    onClick={() => duplicateMutation.mutate(sheet)}
                  >
                    <Copy size={13} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    accessibilityLabel={`Delete ${sheet.character}`}
                    disabled={deleteMutation.isPending}
                    onClick={() => handleDelete(sheet)}
                  >
                    <Trash2 size={13} className="text-danger" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        {meta && (
          <PaginationControls
            page={page}
            totalPages={meta.totalPages}
            summary={`Página ${meta.page} de ${meta.totalPages}`}
            previousLabel="Anterior"
            nextLabel="Próxima"
            onPageChange={setPage}
          />
        )}
      </AsyncListState>
    </div>
  );
}
