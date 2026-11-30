import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { Button } from '@master-sheet/ui/button';
import { AsyncListState } from '../../../components/ui/AsyncListState';
import { Input } from '../../../components/ui/Input';
import { PageHeader } from '../../../components/ui/PageHeader';
import { PaginationControls } from '../../../components/ui/PaginationControls';
import { useDebounce } from '../../../hooks/useDebounce';
import { SheetCard } from '../components/SheetCard';
import { useDashboardSheets } from '../hooks/useDashboardSheets';

export function FichasPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search, 350);
  const { listQuery, duplicateMutation, deleteMutation, handleDelete } =
    useDashboardSheets(debouncedSearch, page);

  const { data, isLoading, isError } = listQuery;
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
