import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { Button } from '@master-sheet/ui/button';
import { AsyncListState } from '../../../components/ui/AsyncListState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { PaginationControls } from '../../../components/ui/PaginationControls';
import { SearchInput } from '../../../components/ui/SearchInput';
import { TagFilterControls } from '../../../components/ui/TagFilterControls';
import { useListFilters, usePageClamp } from '../../../hooks/useListFilters';
import { SheetCard } from '../components/SheetCard';
import { useDashboardSheets } from '../hooks/useDashboardSheets';

export function FichasPage() {
  const navigate = useNavigate();
  const { search, setSearch, debouncedSearch, page, setPage, tagFilter } =
    useListFilters();
  const { listQuery, duplicateMutation, deleteMutation, handleDelete } =
    useDashboardSheets(
      debouncedSearch,
      page,
      tagFilter.selectedTags,
      tagFilter.tagMode,
    );

  const { data, isLoading, isError } = listQuery;
  const sheets = data?.data ?? [];
  const meta = data?.meta;

  usePageClamp(meta?.totalPages, page, setPage);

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

      <div className="relative z-20 flex flex-col md:flex-row gap-3 mb-6 items-start md:items-center">
        <SearchInput
          value={search}
          placeholder="Buscar ficha por nome..."
          onChange={setSearch}
        />

        <TagFilterControls scope="sheet" filter={tagFilter} locale="pt" />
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
          debouncedSearch || tagFilter.selectedTags.length > 0
            ? 'Nenhuma ficha corresponde à sua busca.'
            : 'Comece explorando os templates disponíveis para criar a sua primeira ficha.'
        }
        emptyAction={
          <Button variant="gold" onClick={() => navigate('/templates')}>
            Explorar Galeria de Templates
          </Button>
        }
      >
        <div className="relative z-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sheets.map((sheet) => (
            <SheetCard
              key={sheet.id}
              sheet={sheet}
              isDuplicating={duplicateMutation.isPending}
              isDeleting={deleteMutation.isPending}
              onOpen={(sheetId) => navigate(`/sheets/${sheetId}`)}
              onDuplicate={(target) => duplicateMutation.mutate(target)}
              onDelete={handleDelete}
            />
          ))}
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
