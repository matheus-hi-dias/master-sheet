import React, { useEffect, useMemo, useState } from 'react';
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
import {
  Dices,
  AlertTriangle,
  Plus,
  Tag as TagIcon,
  X,
} from 'lucide-react-native';
import type { TemplateStructure } from '@/types/template';
import {
  NUMERIC_FIELD_TYPES,
  issueMessageKey,
  structureDefaultValues,
  toNumber,
  type SheetData,
  type SheetDetail,
  type Tag as SheetTag,
} from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { formatApiError, translate } from '@/lib/i18n/pt-BR';
import { evaluateFormula } from '@master-sheet/sheet-engine/formula';
import { validateSheetData } from '@master-sheet/sheet-engine/validation';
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

interface DiceAttribute {
  id: string;
  label: string;
  value: number;
}

function collectDiceAttributes(
  structure: TemplateStructure | undefined,
  values: Record<string, unknown>,
): DiceAttribute[] {
  if (!structure) return [];

  const attributes: DiceAttribute[] = [];

  for (const tab of structure.tabs) {
    for (const section of tab.sections) {
      for (const field of section.fields) {
        if (field.type === 'repeater') continue;

        if (field.type === 'formula') {
          try {
            const context: Record<string, number> = {};
            for (const dep of field.dependencies) {
              context[dep] = toNumber(values[dep]);
            }
            const result = evaluateFormula(field.expression, context);

            if (result !== null) {
              attributes.push({
                id: field.id,
                label: field.label,
                value: result,
              });
            }
          } catch {
            // Formulas with unresolved dependencies are skipped.
          }
          continue;
        }

        if (NUMERIC_FIELD_TYPES.includes(field.type)) {
          attributes.push({
            id: field.id,
            label: field.label,
            value: toNumber(values[field.id]),
          });
        }
      }
    }
  }

  return attributes;
}

export default function SheetViewScreen() {
  const { id, templateId } = useLocalSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [localData, setLocalData] = useState<Record<string, unknown>>({});
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>(
    'saved',
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [rollOpen, setRollOpen] = useState(false);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);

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

  // Inicializa o estado local editável para optimistic UI
  useEffect(() => {
    if (sheet?.data) {
      const defaults = structure
        ? structureDefaultValues(structure, sheet.data)
        : sheet.data;
      setLocalData(defaults);

      const firstTab = structure?.tabs?.[0];
      if (firstTab && activeTabId === null) {
        setActiveTabId(firstTab.id);
      }
    }
    // A aba ativa é definida apenas quando o structure chega pela primeira vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tab) => tab.id === activeTabId)) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  // Mutação para Auto-save com Optimistic UI
  const updateSheetMutation = useMutation({
    mutationFn: async (partialData: SheetData) => {
      if (isMock) return partialData;
      return apiClient.sheets.update(String(id), { data: partialData });
    },
    onMutate: async (partialData) => {
      setSaveStatus('saving');
      setSaveError(null);
      await queryClient.cancelQueries({ queryKey: ['sheet', id] });
      const previousSheet = queryClient.getQueryData<MobileSheetRecord>([
        'sheet',
        id,
      ]);

      if (previousSheet) {
        queryClient.setQueryData<MobileSheetRecord>(['sheet', id], {
          ...previousSheet,
          data: { ...previousSheet.data, ...partialData },
        });
      }
      return { previousSheet };
    },
    onSuccess: (updated) => {
      if (!isMock && updated && 'id' in updated) {
        queryClient.setQueryData(['sheet', id], updated);
      }
      setSaveStatus('saved');
      setSaveError(null);
    },
    onError: (err, _partialData, context) => {
      setSaveStatus('error');
      setSaveError(
        formatApiError(err, 'Não foi possível salvar as últimas alterações.'),
      );
      if (context?.previousSheet) {
        queryClient.setQueryData(['sheet', id], context.previousSheet);
        const restored = structure
          ? structureDefaultValues(structure, context.previousSheet.data)
          : context.previousSheet.data;
        setLocalData(restored);
      }
    },
  });

  const updateTagsMutation = useMutation({
    mutationFn: async (nextTags: string[]) => {
      if (isMock) return null;
      return apiClient.sheets.update(String(id), { tags: nextTags });
    },
    onSuccess: (updated) => {
      if (updated) {
        queryClient.setQueryData(['sheet', id], updated);
      }
      queryClient.invalidateQueries({ queryKey: ['mobile-sheets'] });
      queryClient.invalidateQueries({ queryKey: ['tags', 'sheet'] });
      setTagsModalOpen(false);
    },
    onError: (err) => {
      Alert.alert(
        'Erro ao salvar tags',
        formatApiError(err, 'Não foi possível atualizar as tags da ficha.'),
      );
    },
  });

  const handleFieldChange = (key: string, value: unknown) => {
    const updated = { ...localData, [key]: value };
    setLocalData(updated);

    if (structure) {
      const validation = validateSheetData(structure, updated);

      if (!validation.ok) {
        setSaveStatus('error');
        setSaveError(
          validation.issues
            .map((item) => translate(issueMessageKey(item.code)))
            .join('\n'),
        );
        return;
      }
    }

    setSaveError(null);
    updateSheetMutation.mutate({ [key]: value });
  };

  const diceAttributes = useMemo(
    () => collectDiceAttributes(structure, localData),
    [structure, localData],
  );

  const handleRoll = (attribute: DiceAttribute) => {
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

  const activeTab = tabs.find((tab) => tab.id === activeTabId);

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

          <View className="w-12 items-end">
            <View
              className={`w-2 h-2 rounded-full ${
                saveStatus === 'saving'
                  ? 'bg-warning animate-pulse'
                  : saveStatus === 'error'
                    ? 'bg-danger'
                    : 'bg-success'
              }`}
            />
          </View>
        </View>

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
                  const isActive = tab.id === activeTabId;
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
          tags={(sheet?.tags ?? []).map((t) => t.name)}
          saving={updateTagsMutation.isPending}
          onClose={() => setTagsModalOpen(false)}
          onSave={(nextTags) => updateTagsMutation.mutate(nextTags)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
