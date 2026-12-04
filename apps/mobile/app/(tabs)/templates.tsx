import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Alert,
  RefreshControl,
  TextInput,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  FolderOpen,
  Compass,
  AlertTriangle,
  Search,
  ChevronRight,
  Pencil,
  Plus,
  Filter,
} from 'lucide-react-native';
import { apiClient } from '../../lib/apiClient';
import { SYSTEM_LABELS, totalFields } from '@master-sheet/contracts';
import type { TemplateSummary } from '../../types/template';
import { useTagFilter } from '../../hooks/useTagFilter';
import { TemplateFilterMenu } from '../../components/TemplateFilterMenu';
import { TemplatePreviewBottomSheet } from '../../components/TemplatePreviewBottomSheet';
import { Tag } from '@master-sheet/ui/tag';
import { colors } from '@/lib/colors';

const BUILDER_HREF: Href = '/builder';
const BUILDER_EDIT_HREF = (templateId: string): Href =>
  `/builder?templateId=${templateId}` as Href;

function useDebouncedValue(value: string, delay = 350): string {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

export default function TemplatesScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [activeSystem, setActiveSystem] = useState('');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [scope, setScope] = useState<'public' | 'mine'>('public');
  const [previewTemplate, setPreviewTemplate] =
    useState<TemplateSummary | null>(null);

  const debouncedSearch = useDebouncedValue(search);
  const tagFilter = useTagFilter('template');
  const activeFilterCount =
    (activeSystem ? 1 : 0) + tagFilter.selectedTags.length;

  const {
    data,
    isLoading,
    isError,
    isFetchingNextPage,
    isRefetching,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: [
      'mobile-templates',
      {
        search: debouncedSearch,
        system: activeSystem,
        scope,
        ...tagFilter.filterParams,
      },
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      apiClient.templates.list({
        search: debouncedSearch || undefined,
        system: activeSystem || undefined,
        scope,
        ...tagFilter.filterParams,
        page: pageParam,
        limit: 12,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
  });

  const createSheetMutation = useMutation({
    mutationFn: async (tmpl: TemplateSummary) => {
      return apiClient.sheets.create({
        templateId: tmpl.id,
        character: `Ficha de ${tmpl.name}`,
        data: {},
      });
    },
    onSuccess: (data) => {
      setPreviewTemplate(null);
      Alert.alert(
        'Ficha Criada! ✦',
        'Seu novo personagem foi instanciado com sucesso.',
        [
          {
            text: 'Abrir Ficha',
            onPress: () =>
              router.push(`/sheets/${data.id}?templateId=${data.templateId}`),
          },
        ],
      );
    },
    onError: () => {
      Alert.alert(
        'Erro ao instanciar',
        'Não foi possível criar a ficha a partir deste modelo no momento.',
      );
    },
  });

  const templates = data?.pages.flatMap((page) => page.data) ?? [];

  const renderTemplateCard = ({ item }: { item: TemplateSummary }) => {
    const isOfficial = item.isOfficial || item.author?.name === 'Master-Sheet';
    const systemLabel = SYSTEM_LABELS[item.system] ?? item.system;
    const fieldCount = totalFields(item.structure);

    return (
      <Pressable
        onPress={() => setPreviewTemplate(item)}
        className="bg-bg-card border border-border rounded-card p-4 mb-4 active:border-gold/60 active:bg-gold/5"
      >
        <View className="flex-row items-start justify-between mb-2">
          <View className="flex-1 pr-2">
            <Text className="font-display font-bold text-base text-text-main">
              {item.name}
            </Text>
            <Text className="text-[10px] text-text-muted uppercase tracking-widest mt-0.5">
              Por {item.author?.name || 'Comunidade'} {isOfficial ? '✦' : ''}
            </Text>
          </View>
          <FolderOpen size={20} color={colors.gold} />
        </View>

        <Text
          className="text-xs text-text-muted font-body leading-relaxed mb-3"
          numberOfLines={3}
        >
          {item.description ||
            'Nenhuma descrição fornecida para as regras deste sistema.'}
        </Text>

        <View className="flex-row flex-wrap gap-1.5 mb-3">
          <View className="bg-gold/10 border border-gold/30 px-2 py-0.5 rounded-full">
            <Text className="text-[9px] text-gold uppercase tracking-wider font-bold">
              {systemLabel}
            </Text>
          </View>
          <View className="bg-bg-panel border border-border px-2 py-0.5 rounded-full">
            <Text className="text-[9px] text-text-muted uppercase tracking-wider font-bold">
              {item.structure.tabs.length} abas · {fieldCount} campos
            </Text>
          </View>
        </View>

        {item.tags.length > 0 && (
          <View className="flex-row flex-wrap gap-1.5 mb-3">
            {item.tags.map((tag) => (
              <Tag key={tag.id} variant="display">
                {tag.name}
              </Tag>
            ))}
          </View>
        )}

        <View className="flex-row items-center justify-between pt-1 border-t border-border/60 mt-1">
          <View className="flex-row items-center gap-1">
            <Text className="text-gold font-bold text-[11px] uppercase tracking-widest">
              Ver modelo
            </Text>
            <ChevronRight size={14} color={colors.gold} />
          </View>
          {scope === 'mine' ? (
            <Pressable
              onPress={() => router.push(BUILDER_EDIT_HREF(item.id))}
              className="flex-row items-center gap-1.5 px-2.5 py-1.5 rounded-card border border-border active:border-gold/60 active:bg-gold/5"
            >
              <Pencil size={12} color={colors.gold} />
              <Text className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Editar
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg-app">
      {/* Cabeçalho + busca + filtros */}
      <View className="px-4 pt-4 pb-3 bg-bg-panel border-b border-border">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="font-display font-bold text-xl text-text-main tracking-widest">
              Galeria de Modelos
            </Text>
            <Text className="text-[10px] text-text-muted uppercase tracking-[0.1em] mt-0.5">
              Sistemas e regras disponíveis
            </Text>
          </View>
        </View>

        {/* Escopo: Explorar vs Meus modelos */}
        <View className="mt-4 flex-row items-center gap-2">
          <View className="flex-1 flex-row bg-bg-card border border-border rounded-card p-1">
            {(
              [
                { key: 'public', label: 'Explorar' },
                { key: 'mine', label: 'Meus modelos' },
              ] as const
            ).map((option) => {
              const active = scope === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => {
                    setScope(option.key);
                    tagFilter.resetFilters();
                  }}
                  className={`flex-1 py-2 rounded-lg items-center ${
                    active ? 'bg-gold' : ''
                  }`}
                >
                  <Text
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      active ? 'text-on-gold' : 'text-text-muted'
                    }`}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {scope === 'mine' ? (
            <Pressable
              onPress={() => router.push(BUILDER_HREF)}
              hitSlop={8}
              className="p-2 border border-gold/60 rounded-card flex-row items-center gap-1 active:bg-gold/10"
            >
              <Plus size={14} color={colors.gold} />
              <Text className="text-[10px] font-bold uppercase tracking-wider text-gold">
                Novo
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Busca + botão de filtros */}
        <View className="mt-4 flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center bg-bg-card border border-border rounded-card px-3">
            <Search size={16} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar modelos..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              className="flex-1 py-2.5 pl-2 text-text-main font-body text-sm"
            />
          </View>
          <Pressable
            onPress={() => setFilterMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Abrir filtros"
            accessibilityState={{ expanded: filterMenuOpen }}
            testID="open-filters-button"
            className={`relative min-h-[44px] min-w-[44px] px-3 rounded-card border items-center justify-center active:opacity-70 ${
              activeFilterCount > 0
                ? 'bg-gold/15 border-gold'
                : 'bg-bg-card border-border'
            }`}
          >
            <Filter
              size={18}
              color={activeFilterCount > 0 ? colors.gold : colors.textMuted}
            />
            {activeFilterCount > 0 ? (
              <View className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gold items-center justify-center">
                <Text className="text-[10px] font-bold text-on-gold">
                  {activeFilterCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      {/* Lista */}
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.gold} />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center p-6">
          <AlertTriangle
            size={48}
            color="#e74c3c"
            className="mb-3 animate-pulse"
          />
          <Text className="font-display font-bold text-base text-danger text-center mb-1">
            Falha ao carregar modelos
          </Text>
          <Text className="text-xs text-text-muted text-center">
            Não foi possível listar os modelos no momento. puxe para recarregar.
          </Text>
        </View>
      ) : (
        <FlatList
          data={templates}
          keyExtractor={(item) => item.id}
          renderItem={renderTemplateCard}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={colors.gold}
              colors={[colors.gold]}
            />
          }
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            isFetchingNextPage ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color={colors.gold} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            scope === 'mine' ? (
              <View className="flex-1 items-center justify-center py-12">
                <Compass
                  size={48}
                  color={colors.gold}
                  opacity={0.5}
                  className="mb-4 animate-pulse"
                />
                <Text className="font-display font-bold text-base text-text-main text-center mb-1">
                  Nenhum modelo seu ainda
                </Text>
                <Text className="text-xs text-text-muted text-center max-w-xs mb-4">
                  Crie seu primeiro modelo para montar sua própria ficha.
                </Text>
                <Pressable
                  onPress={() => router.push(BUILDER_HREF)}
                  className="bg-gold px-5 py-3 rounded-card items-center active:bg-gold-dim"
                >
                  <Text className="text-on-gold font-bold text-xs uppercase tracking-widest">
                    + Criar modelo
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View className="flex-1 items-center justify-center py-12">
                <Compass
                  size={48}
                  color={colors.gold}
                  opacity={0.5}
                  className="mb-4 animate-pulse"
                />
                <Text className="font-display font-bold text-base text-text-main text-center mb-1">
                  Nenhum sistema encontrado
                </Text>
                <Text className="text-xs text-text-muted text-center max-w-xs">
                  Tente ajustar a busca ou os filtros aplicados.
                </Text>
              </View>
            )
          }
        />
      )}

      <TemplateFilterMenu
        visible={filterMenuOpen}
        selectedSystem={activeSystem}
        selectedTags={tagFilter.selectedTags}
        tagMode={tagFilter.tagMode}
        availableTags={tagFilter.availableTags}
        onClose={() => setFilterMenuOpen(false)}
        onApply={({ system, tags, tagMode }) => {
          setActiveSystem(system);
          tagFilter.applyFilters(tags, tagMode);
          setFilterMenuOpen(false);
        }}
        onClear={() => {
          setActiveSystem('');
          tagFilter.resetFilters();
          setFilterMenuOpen(false);
        }}
      />

      <TemplatePreviewBottomSheet
        template={previewTemplate}
        visible={previewTemplate !== null}
        creating={createSheetMutation.isPending}
        onClose={() => setPreviewTemplate(null)}
        onCreate={(template) => createSheetMutation.mutate(template)}
      />
    </SafeAreaView>
  );
}
