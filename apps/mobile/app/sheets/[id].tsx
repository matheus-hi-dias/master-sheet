import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiClient } from '@/lib/apiClient';
import { mobileOfflineQueue } from '@/lib/offlineQueue';
import type { EnqueueSheetUpdateResult } from '@master-sheet/api-client';
import {
  Dices,
  AlertTriangle,
  Plus,
  Tag as TagIcon,
  X,
} from 'lucide-react-native';
import type { TemplateStructure } from '@/types/template';
import {
  issueMessageKey,
  structureDefaultValues,
  type SheetData,
  type SheetDetail,
  type Tag as SheetTag,
} from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { formatApiError, translate } from '@/lib/i18n/pt-BR';
import {
  collectRollableAttributes,
  type RollableAttribute,
} from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
import { MobileSyncStatusBanner } from '@/components/MobileSyncStatusBanner';
import { DynamicSheetRenderer } from '@/components/sheet/DynamicSheetRenderer';
import { SheetTagsModal } from '@/components/sheet/SheetTagsModal';
import { colors } from '@/lib/colors';

type MobileSheetRecord = Pick<
  SheetDetail,
  'id' | 'character' | 'data' | 'computed'
> & {
  updatedAt?: string;
  tags?: SheetTag[];
  template?: {
    name: string;
    structure?: TemplateStructure;
  };
};

export default function SheetViewScreen() {
  const { id, templateId } = useLocalSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [editedState, setEditedState] = useState<{
    sheetId: string;
    values: Record<string, unknown>;
  }>({ sheetId: '', values: {} });
  const [saveStatus, setSaveStatus] = useState<
    'saved' | 'saving' | 'queued' | 'error'
  >('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [rollOpen, setRollOpen] = useState(false);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);

  const pendingPatchRef = useRef<SheetData>({});
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSheetIdRef = useRef<string | null>(null);
  const localDataRef = useRef<Record<string, unknown>>({});

  const isMock = typeof id === 'string' && id.startsWith('mock-');

  const {
    data: sheet,
    isLoading,
    isError,
    refetch,
  } = useQuery<MobileSheetRecord>({
    queryKey: ['sheet', id],
    queryFn: async () => {
      if (isMock) {
        let tmplName = 'Sistema Customizado';
        let structure: TemplateStructure | undefined;

        if (templateId) {
          try {
            const detail = await apiClient.templates.detail(String(templateId));
            tmplName = detail.name;
            structure = detail.structure;
          } catch {
            structure = undefined;
          }
        }

        return {
          id: id as string,
          character: 'Personagem em Treinamento',
          data: {},
          computed: {},
          template: { name: tmplName, structure },
        };
      }
      return apiClient.sheets.detail(String(id));
    },
  });

  const structure = sheet?.template?.structure;
  const tabs = useMemo(() => structure?.tabs ?? [], [structure]);
  const sheetId = sheet?.id ?? '';

  const baseDefaults = useMemo(() => {
    if (!sheet?.data) return {};
    return structure
      ? structureDefaultValues(structure, sheet.data)
      : sheet.data;
  }, [sheet, structure]);

  const localData = useMemo(
    () => ({
      ...baseDefaults,
      ...(sheetId && editedState.sheetId === sheetId ? editedState.values : {}),
    }),
    [baseDefaults, editedState, sheetId],
  );

  useEffect(() => {
    localDataRef.current = localData;
  }, [localData]);

  const resolvedActiveTabId = tabs.some((tab) => tab.id === activeTabId)
    ? activeTabId
    : (tabs[0]?.id ?? null);

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current) {
        clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
      const targetId = pendingSheetIdRef.current;
      const pendingKeys = Object.keys(pendingPatchRef.current);
      if (pendingKeys.length > 0 && targetId && !isMock) {
        const patch = { ...pendingPatchRef.current };
        pendingPatchRef.current = {};
        void mobileOfflineQueue
          .enqueueSheetUpdate(targetId, { data: patch })
          .then((outcome) => {
            if (outcome.status === 'synced') {
              queryClient.setQueryData(['sheet', targetId], outcome.sheet);
              void queryClient.invalidateQueries({
                queryKey: ['mobile-sheets'],
              });
            }
          })
          .catch(() => undefined);
      }
    };
  }, [isMock, queryClient]);

  const applySyncedSheet = React.useCallback(
    (updated?: MobileSheetRecord) => {
      if (updated) {
        queryClient.setQueryData(['sheet', id], updated);
      }
      void queryClient.invalidateQueries({ queryKey: ['mobile-sheets'] });
      const hasPending =
        pendingTimerRef.current !== null ||
        Object.keys(pendingPatchRef.current).length > 0;
      if (!hasPending) {
        setEditedState((prev) =>
          prev.sheetId === sheetId ? { sheetId: '', values: {} } : prev,
        );
        setSaveStatus('saved');
        setSaveError(null);
      }
    },
    [id, queryClient, sheetId],
  );

  const snapshotAndPatchCache = React.useCallback(
    async (
      patcher: (prev: MobileSheetRecord) => MobileSheetRecord,
    ): Promise<{ previousSheet: MobileSheetRecord | undefined }> => {
      await queryClient.cancelQueries({ queryKey: ['sheet', id] });
      const previousSheet = queryClient.getQueryData<MobileSheetRecord>([
        'sheet',
        id,
      ]);
      if (previousSheet) {
        queryClient.setQueryData<MobileSheetRecord>(
          ['sheet', id],
          patcher(previousSheet),
        );
      }
      return { previousSheet };
    },
    [id, queryClient],
  );

  useEffect(() => {
    if (!sheetId || isMock) return;
    const offReconciled = mobileOfflineQueue.onReconciled(
      ({ mutation, result }) => {
        if (mutation.resourceId !== sheetId) return;
        applySyncedSheet(result);
      },
    );
    const offRejected = mobileOfflineQueue.onRejected(({ mutation, error }) => {
      if (mutation.resourceId !== sheetId) return;
      pendingPatchRef.current = {};
      setEditedState({ sheetId: '', values: {} });
      setSaveStatus('error');
      setSaveError(
        formatApiError(error, 'Não foi possível salvar as últimas alterações.'),
      );
      void queryClient.invalidateQueries({ queryKey: ['sheet', id] });
    });
    return () => {
      offReconciled();
      offRejected();
    };
  }, [applySyncedSheet, id, isMock, queryClient, sheetId]);

  // Mutação para Auto-save com Optimistic UI e fila offline
  const updateSheetMutation = useMutation({
    mutationFn: async (
      partialData: SheetData,
    ): Promise<EnqueueSheetUpdateResult | null> => {
      if (isMock) return null;
      return mobileOfflineQueue.enqueueSheetUpdate(String(id), {
        data: partialData,
      });
    },
    onMutate: async (partialData) => {
      setSaveStatus('saving');
      setSaveError(null);
      return snapshotAndPatchCache((previous) => ({
        ...previous,
        data: { ...previous.data, ...partialData },
      }));
    },
    onSuccess: (outcome) => {
      if (!isMock && outcome?.status === 'queued') {
        const hasPending =
          pendingTimerRef.current !== null ||
          Object.keys(pendingPatchRef.current).length > 0;
        if (!hasPending) {
          setSaveStatus('queued');
          setSaveError(null);
        }
        return;
      }
      applySyncedSheet(
        outcome?.status === 'synced' ? outcome.sheet : undefined,
      );
    },
    onError: (err, _partialData, context) => {
      setSaveStatus('error');
      setSaveError(
        formatApiError(err, 'Não foi possível salvar as últimas alterações.'),
      );
      pendingPatchRef.current = {};
      setEditedState({ sheetId: '', values: {} });
      if (context?.previousSheet) {
        queryClient.setQueryData(['sheet', id], context.previousSheet);
      }
    },
  });

  const updateTagsMutation = useMutation({
    mutationFn: async (
      nextTags: string[],
    ): Promise<EnqueueSheetUpdateResult | null> => {
      if (isMock) return null;
      return mobileOfflineQueue.enqueueSheetUpdate(String(id), {
        tags: nextTags,
      });
    },
    onMutate: async (nextTags) => {
      if (isMock) return { previousSheet: undefined };
      return snapshotAndPatchCache((previous) => ({
        ...previous,
        tags: nextTags.map((name, idx) => ({
          id: `pending-${idx}-${name}`,
          name,
        })),
      }));
    },
    onSuccess: (outcome) => {
      if (outcome?.status === 'synced') {
        applySyncedSheet(outcome.sheet);
        void queryClient.invalidateQueries({ queryKey: ['tags', 'sheet'] });
      } else if (outcome?.status === 'queued') {
        setSaveStatus('queued');
      }
      setTagsModalOpen(false);
    },
    onError: (err, _nextTags, context) => {
      if (context?.previousSheet) {
        queryClient.setQueryData(['sheet', id], context.previousSheet);
      }
      Alert.alert(
        'Erro ao salvar tags',
        formatApiError(err, 'Não foi possível atualizar as tags da ficha.'),
      );
    },
  });

  const handleFieldChange = (key: string, value: unknown) => {
    const nextLocal = { ...localDataRef.current, [key]: value };
    localDataRef.current = nextLocal;
    setEditedState((prev) => ({
      sheetId,
      values: {
        ...(prev.sheetId === sheetId ? prev.values : {}),
        [key]: value,
      },
    }));

    if (structure) {
      const validation = validateSheetData(structure, nextLocal);

      if (!validation.ok) {
        if (pendingTimerRef.current) {
          clearTimeout(pendingTimerRef.current);
          pendingTimerRef.current = null;
        }
        setSaveStatus('error');
        setSaveError(
          validation.issues
            .map((item) => translate(issueMessageKey(item.code)))
            .join('\n'),
        );
        return;
      }
    }

    pendingPatchRef.current = { ...pendingPatchRef.current, [key]: value };
    pendingSheetIdRef.current = String(id);
    setSaveError(null);
    setSaveStatus('saving');

    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
    }

    pendingTimerRef.current = setTimeout(() => {
      pendingTimerRef.current = null;
      const patch = { ...pendingPatchRef.current };
      pendingPatchRef.current = {};
      if (Object.keys(patch).length > 0) {
        updateSheetMutation.mutate(patch);
      }
    }, 500);
  };

  const diceAttributes = useMemo(
    () => collectRollableAttributes(structure, localData, sheet?.computed),
    [structure, localData, sheet?.computed],
  );

  const handleRoll = (attribute: RollableAttribute) => {
    setRollOpen(false);
    const d20 = Math.floor(Math.random() * 20) + 1;
    const total = d20 + attribute.value;

    Alert.alert(
      '🎲 Teste de Atributo',
      `${attribute.label} (mod ${attribute.value >= 0 ? '+' : ''}${attribute.value})\n\nDado: ${d20}\n✦ Total: ${total}`,
      [{ text: 'Incrível!' }],
    );
  };

  const localName =
    typeof localData.name === 'string' ? localData.name : undefined;
  const sheetName = sheet?.character || localName || 'Ficha do Aventureiro';
  const systemName = sheet?.template?.name || 'Sistema Dinâmico';

  const sheetTagNames = useMemo(
    () => (sheet?.tags ?? []).map((t) => t.name),
    [sheet?.tags],
  );

  const activeTab = tabs.find((tab) => tab.id === resolvedActiveTabId);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-bg-app">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        {/* Cabeçalho */}
        <View className="px-4 pt-3 pb-3 bg-bg-panel border-b border-border flex-row items-center justify-between">
          <Pressable
            onPress={() => router.back()}
            className="p-2 -ml-2 active:opacity-60"
          >
            <Text className="text-gold font-bold text-base">◀ Voltar</Text>
          </Pressable>

          <View className="flex-1 px-4 items-center">
            <Text className="font-display font-bold text-base text-text-main truncate">
              {sheetName}
            </Text>
            <Text className="text-[10px] text-text-muted uppercase tracking-widest mt-0.5 truncate">
              {systemName}
            </Text>
          </View>

          <View className="flex-row items-center justify-end min-w-[48px] gap-1.5">
            <View
              testID="mobile-save-dot"
              className={`w-2 h-2 rounded-full ${
                saveStatus === 'saving' || saveStatus === 'queued'
                  ? 'bg-warning'
                  : saveStatus === 'error'
                    ? 'bg-danger'
                    : 'bg-success'
              }`}
            />
            {saveStatus === 'queued' ? (
              <Text className="text-[10px] font-bold uppercase tracking-wider text-warning">
                Na fila
              </Text>
            ) : null}
          </View>
        </View>

        <MobileSyncStatusBanner />

        {saveError ? (
          <View className="mx-4 mt-3 px-3 py-2 rounded-card border border-danger/50 bg-danger/5">
            <Text className="text-[11px] text-danger">{saveError}</Text>
          </View>
        ) : null}

        {!isMock && !isLoading && !isError && (
          <View className="px-4 py-2 bg-bg-panel/60 border-b border-border flex-row items-center flex-wrap gap-2">
            <TagIcon size={13} color={colors.gold} />
            {(sheet?.tags ?? []).map((tag) => (
              <Tag key={tag.id} variant="display" active>
                {tag.name}
              </Tag>
            ))}
            <Pressable
              onPress={() => setTagsModalOpen(true)}
              className="min-h-[44px] flex-row items-center px-3 rounded-full border border-border bg-bg-card active:border-gold"
            >
              <Plus size={12} color={colors.gold} />
              <Text className="ml-1 text-[11px] font-bold text-gold">
                + Tag
              </Text>
            </Pressable>
          </View>
        )}

        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color={colors.gold} />
          </View>
        ) : isError ? (
          <View className="flex-1 items-center justify-center p-6">
            <AlertTriangle size={48} color="#e74c3c" className="mb-2" />
            <Text className="font-display font-bold text-base text-danger text-center">
              Ficha Inacessível
            </Text>
            <Pressable
              onPress={() => refetch()}
              className="mt-4 border border-gold px-4 py-2 rounded-card"
            >
              <Text className="text-gold text-xs font-bold uppercase tracking-widest">
                Tentar novamente
              </Text>
            </Pressable>
          </View>
        ) : tabs.length === 0 ? (
          <View className="flex-1 items-center justify-center p-6">
            <AlertTriangle size={40} color={colors.gold} className="mb-3" />
            <Text className="font-display font-bold text-base text-text-main text-center mb-1">
              Modelo sem estrutura
            </Text>
            <Text className="text-xs text-text-muted text-center">
              O template desta ficha ainda não possui abas configuradas.
            </Text>
          </View>
        ) : (
          <>
            {/* Abas Deslizáveis do template */}
            <View className="bg-bg-panel/50 border-b border-border">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 12 }}
              >
                {tabs.map((tab) => {
                  const isActive = tab.id === resolvedActiveTabId;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setActiveTabId(tab.id)}
                      className={`py-3 px-4 border-b-2 transition-all ${
                        isActive ? 'border-gold' : 'border-transparent'
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isActive ? 'text-gold' : 'text-text-muted'
                        }`}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
              showsVerticalScrollIndicator={false}
            >
              {activeTab ? (
                <DynamicSheetRenderer
                  tab={activeTab}
                  values={localData}
                  onChange={handleFieldChange}
                />
              ) : null}
            </ScrollView>
          </>
        )}

        {/* Floating Action Button (FAB) Rolagem Contextual */}
        {tabs.length > 0 && diceAttributes.length > 0 && (
          <Pressable
            onPress={() => setRollOpen(true)}
            className="absolute bottom-6 right-6 w-16 h-16 rounded-full bg-gold items-center justify-center shadow-card border-2 border-gold-dim active:scale-95 transition-all"
          >
            <Dices size={28} color={colors.onGold} />
          </Pressable>
        )}

        {/* Modal contextual de atributos */}
        <Modal
          visible={rollOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setRollOpen(false)}
        >
          <View className="flex-1 justify-end bg-black/60">
            <Pressable
              className="absolute inset-0"
              onPress={() => setRollOpen(false)}
            />
            <View className="bg-bg-panel border-t border-border rounded-t-3xl max-h-[70%]">
              <View className="items-center py-2.5">
                <View className="w-10 h-1 rounded-full bg-border" />
              </View>
              <View className="flex-row items-center px-5 pb-3">
                <Dices size={16} color={colors.gold} />
                <Text className="ml-2 font-display font-bold text-sm text-text-main uppercase tracking-widest">
                  Roletar Atributo
                </Text>
                <Pressable
                  onPress={() => setRollOpen(false)}
                  className="ml-auto p-1"
                  hitSlop={8}
                >
                  <X size={18} color={colors.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                contentContainerStyle={{
                  paddingHorizontal: 20,
                  paddingBottom: 28,
                  gap: 8,
                }}
              >
                {diceAttributes.map((attribute) => (
                  <Pressable
                    key={attribute.id}
                    onPress={() => handleRoll(attribute)}
                    className="bg-bg-card border border-border rounded-card px-4 py-3 flex-row items-center active:border-gold/60"
                  >
                    <Text className="text-sm font-bold text-text-main flex-1">
                      {attribute.label}
                    </Text>
                    <View className="bg-gold/10 border border-gold/30 px-2.5 py-1 rounded-full">
                      <Text className="text-[11px] text-gold font-bold tabular-nums">
                        {attribute.value >= 0 ? '+' : ''}
                        {attribute.value}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>

        <SheetTagsModal
          visible={tagsModalOpen}
          tags={sheetTagNames}
          saving={updateTagsMutation.isPending}
          onClose={() => setTagsModalOpen(false)}
          onSave={(nextTags) => updateTagsMutation.mutate(nextTags)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
