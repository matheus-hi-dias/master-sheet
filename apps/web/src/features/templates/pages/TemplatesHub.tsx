import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FileText, Compass, Sparkles, ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import { AsyncListState } from '../../../components/ui/AsyncListState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { PaginationControls } from '../../../components/ui/PaginationControls';
import { Button } from '@master-sheet/ui/button';
import { SearchInput } from '../../../components/ui/SearchInput';
import { TagFilterControls } from '../../../components/ui/TagFilterControls';
import { TemplateCard, type TemplateData } from '../components/TemplateCard';
import { TemplateDetailDrawer } from '../components/TemplateDetailDrawer';
import { apiClient } from '../../../lib/apiClient';
import { DEFAULT_SYSTEMS, SYSTEM_LABELS } from '@master-sheet/contracts';
import type { TemplateSummary } from '../types/templates';
import { useListFilters, usePageClamp } from '../../../hooks/useListFilters';
import { useCreateSheet } from '../../sheets/hooks/useCreateSheet';
import { useForkTemplate } from '../hooks/useForkTemplate';
import { useDeleteTemplate } from '../hooks/useDeleteTemplate';

type HubTab = 'gallery' | 'mine';

const PAGE_SIZE = 12;

const TAB_OPTIONS: { id: HubTab; label: string }[] = [
  { id: 'gallery', label: 'Community Gallery' },
  { id: 'mine', label: 'My Templates' },
];

function toTemplateData(t: TemplateSummary): TemplateData {
  return {
    id: t.id,
    name: t.name,
    desc: t.description || 'No description provided.',
    iconNode: <FileText size={32} />,
    official: t.isOfficial,
    creator: t.author?.name || 'Unknown',
    tags: t.tags.map((tag) => tag.name),
    system: t.system,
  };
}

export function TemplatesHub() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: HubTab = searchParams.get('tab') === 'mine' ? 'mine' : 'gallery';
  const [system, setSystem] = useState('');
  const { search, setSearch, debouncedSearch, page, setPage, tagFilter } =
    useListFilters();
  const [drawerState, setDrawerState] = useState<{
    tab: HubTab;
    template: TemplateSummary;
  } | null>(null);
  const drawerTemplate = drawerState?.tab === tab ? drawerState.template : null;
  const forkMutation = useForkTemplate();
  const deleteMutation = useDeleteTemplate();
  const createSheetMutation = useCreateSheet();

  const scope: 'public' | 'mine' = tab === 'gallery' ? 'public' : 'mine';

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: [
      'templates',
      {
        scope,
        search: debouncedSearch,
        system,
        tags: tagFilter.selectedTags,
        tagMode: tagFilter.tagMode,
        page,
      },
    ],
    queryFn: () =>
      apiClient.templates.list({
        scope,
        search: debouncedSearch || undefined,
        system: system || undefined,
        tags:
          tagFilter.selectedTags.length > 0
            ? tagFilter.selectedTags
            : undefined,
        tagMode:
          tagFilter.selectedTags.length > 0 ? tagFilter.tagMode : undefined,
        page,
        limit: PAGE_SIZE,
      }),
  });

  const templates = data?.data ?? [];
  const meta = data?.meta;

  usePageClamp(meta?.totalPages, page, setPage);

  const changeTab = (next: HubTab) => {
    setPage(1);
    tagFilter.clearTags();
    setDrawerState(null);
    setSearchParams(next === 'mine' ? { tab: 'mine' } : {}, {
      replace: true,
    });
  };

  const handleDelete = (t: TemplateSummary) => {
    const confirmed = window.confirm(
      `Delete template "${t.name}"? This action cannot be undone.`,
    );
    if (confirmed) {
      deleteMutation.mutate(t.id);
      if (drawerTemplate?.id === t.id) {
        setDrawerState(null);
      }
    }
  };

  const handleUse = (t: TemplateSummary) => {
    createSheetMutation.mutate(t);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 animate-fade-in">
      <PageHeader
        title="Templates Hub"
        subtitle={
          tab === 'gallery'
            ? 'Discover community templates for your next adventure'
            : 'Your private templates — edit, duplicate and manage'
        }
      >
        <Button
          variant="gold"
          size="sm"
          onClick={() => navigate('/templates/builder')}
        >
          <Sparkles size={14} /> + Create Template
        </Button>
      </PageHeader>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border mb-6">
        {TAB_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => changeTab(option.id)}
            className={`relative px-4 py-2.5 text-[12px] font-bold uppercase tracking-[0.08em] transition-colors cursor-pointer ${
              tab === option.id
                ? 'text-gold'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            {option.label}
            {tab === option.id && (
              <span className="absolute inset-x-0 -bottom-px h-0.5 bg-gold rounded-full" />
            )}
          </button>
        ))}
        {isFetching && !isLoading && (
          <span className="ml-auto text-[11px] text-text-muted animate-pulse">
            Loading…
          </span>
        )}
      </div>

      {/* Search + filters */}
      <div className="relative z-20 flex flex-col md:flex-row md:flex-wrap gap-3 mb-6 items-stretch md:items-center">
        <SearchInput
          value={search}
          placeholder="Search templates…"
          onChange={setSearch}
        />

        <div className="relative">
          <select
            aria-label="Filter by system"
            value={system}
            onChange={(e) => {
              setSystem(e.target.value);
              setPage(1);
            }}
            className="h-[38px] min-w-[180px] appearance-none cursor-pointer rounded-card border border-border bg-bg-panel px-3 pr-8 text-[13px] text-text-main outline-none transition-all duration-200 focus:border-gold focus:shadow-[0_0_0_3px_rgba(212,175,55,0.12)]"
          >
            <option value="">All systems</option>
            {DEFAULT_SYSTEMS.map((s) => (
              <option key={s} value={s}>
                {SYSTEM_LABELS[s] ?? s}
              </option>
            ))}
          </select>
          <ChevronDown
            size={14}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
        </div>

        <TagFilterControls scope="template" filter={tagFilter} locale="en" />
      </div>

      <AsyncListState
        isLoading={isLoading}
        isError={isError}
        isEmpty={templates.length === 0}
        errorTitle="Failed to load templates"
        errorSubtitle="Could not connect to the server."
        emptyIcon={
          <Compass size={48} className="text-gold/50 mb-4 animate-pulse" />
        }
        emptyTitle="No templates found"
        emptySubtitle="Try adjusting your filters or search terms."
      >
        <div className="relative z-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {templates.map((t) => (
            <TemplateCard
              key={t.id}
              tmpl={toTemplateData(t)}
              mode={tab}
              isUsing={createSheetMutation.isPending}
              isForking={forkMutation.isPending}
              isDeleting={deleteMutation.isPending}
              onUse={() => handleUse(t)}
              onDetail={() => setDrawerState({ tab, template: t })}
              onFork={() => forkMutation.mutate(t.id)}
              onEdit={() => navigate(`/templates/builder/${t.id}`)}
              onDelete={() => handleDelete(t)}
            />
          ))}
        </div>

        {meta && (
          <PaginationControls
            page={page}
            totalPages={meta.totalPages}
            summary={`Page ${meta.page} of ${meta.totalPages} · ${meta.total} template${meta.total !== 1 ? 's' : ''}`}
            onPageChange={setPage}
          />
        )}
      </AsyncListState>

      {drawerTemplate && (
        <TemplateDetailDrawer
          template={drawerTemplate}
          onClose={() => setDrawerState(null)}
        />
      )}
    </div>
  );
}
