import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronUp, Filter, X } from 'lucide-react-native';
import {
  DEFAULT_SYSTEMS,
  SYSTEM_LABELS,
  type Tag as TagItem,
  type TagFilterMode,
} from '@master-sheet/contracts';
import { Button } from '@master-sheet/ui/button';
import { Tag } from '@master-sheet/ui/tag';
import { colors } from '@/lib/colors';

export interface TemplateFilterValues {
  system: string;
  tags: string[];
  tagMode: TagFilterMode;
}

export interface TemplateFilterMenuProps {
  visible: boolean;
  selectedSystem: string;
  selectedTags: string[];
  tagMode: TagFilterMode;
  availableTags: TagItem[];
  onClose: () => void;
  onApply: (values: TemplateFilterValues) => void;
  onClear: () => void;
}

const SYSTEM_OPTIONS: { key: string; label: string; value: string }[] = [
  { key: 'all', label: 'Todos', value: '' },
  ...DEFAULT_SYSTEMS.map((system) => ({
    key: system,
    label: SYSTEM_LABELS[system] ?? system,
    value: system,
  })),
];

const TAG_MODE_OPTIONS: { key: TagFilterMode; label: string }[] = [
  { key: 'or', label: 'OU' },
  { key: 'and', label: 'E' },
];

interface FilterSubmenuProps {
  title: string;
  badge?: string | null;
  expanded: boolean;
  onToggle: () => void;
  testID: string;
  className?: string;
  children: React.ReactNode;
}

function FilterSubmenu({
  title,
  badge,
  expanded,
  onToggle,
  testID,
  className,
  children,
}: FilterSubmenuProps) {
  return (
    <View
      className={`border border-border rounded-card bg-bg-card overflow-hidden ${className ?? ''}`}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        testID={testID}
        className="min-h-[48px] px-4 py-3 flex-row items-center justify-between active:opacity-80"
      >
        <View className="flex-row items-center gap-2 flex-1 pr-2">
          <Text className="font-display font-bold text-xs text-text-main uppercase tracking-widest">
            {title}
          </Text>
          {badge ? (
            <View className="bg-gold/15 border border-gold/40 px-2 py-0.5 rounded-full">
              <Text className="text-[10px] font-bold text-gold uppercase tracking-wider">
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        {expanded ? (
          <ChevronUp size={18} color={colors.gold} />
        ) : (
          <ChevronDown size={18} color={colors.textMuted} />
        )}
      </Pressable>

      {expanded ? (
        <View className="px-4 pb-4 pt-3 border-t border-border">
          {children}
        </View>
      ) : null}
    </View>
  );
}

export function TemplateFilterMenu({
  visible,
  selectedSystem,
  selectedTags,
  tagMode,
  availableTags,
  onClose,
  onApply,
  onClear,
}: TemplateFilterMenuProps) {
  const [draftSystem, setDraftSystem] = useState(selectedSystem);
  const [draftTags, setDraftTags] = useState<string[]>(selectedTags);
  const [draftTagMode, setDraftTagMode] = useState<TagFilterMode>(tagMode);
  const [systemsExpanded, setSystemsExpanded] = useState(false);
  const [tagsExpanded, setTagsExpanded] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraftSystem(selectedSystem);
      setDraftTags(selectedTags);
      setDraftTagMode(tagMode);
      setSystemsExpanded(false);
      setTagsExpanded(false);
    }
  }, [visible, selectedSystem, selectedTags, tagMode]);

  const mergedTags = useMemo(() => {
    const seen = new Set<string>();
    const items: { key: string; name: string }[] = [];

    for (const tag of availableTags) {
      if (!seen.has(tag.name)) {
        seen.add(tag.name);
        items.push({ key: tag.id, name: tag.name });
      }
    }

    for (const name of draftTags) {
      if (!seen.has(name)) {
        seen.add(name);
        items.push({ key: `draft-${name}`, name });
      }
    }

    return items;
  }, [availableTags, draftTags]);

  if (!visible) return null;

  const toggleDraftTag = (name: string) => {
    setDraftTags((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar menu de filtros"
          testID="filter-menu-backdrop"
          className="absolute inset-0"
          onPress={onClose}
        />

        <View className="bg-bg-panel border-t border-border rounded-t-3xl max-h-[85%]">
          <View className="flex-row items-center justify-between px-5 py-3.5 border-b border-border">
            <View className="flex-row items-center gap-2">
              <Filter size={16} color={colors.gold} />
              <Text className="font-display font-bold text-base text-text-main uppercase tracking-widest">
                Filtros
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Fechar filtros"
              testID="filter-menu-close"
              className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
            >
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16 }}
          >
            <FilterSubmenu
              title="Sistemas"
              badge={
                draftSystem !== ''
                  ? (SYSTEM_LABELS[draftSystem] ?? draftSystem)
                  : null
              }
              expanded={systemsExpanded}
              onToggle={() => setSystemsExpanded((prev) => !prev)}
              testID="submenu-sistemas"
              className="mb-3"
            >
              <View className="flex-row flex-wrap gap-2">
                {SYSTEM_OPTIONS.map((option) => {
                  const isActive = draftSystem === option.value;
                  return (
                    <Pressable
                      key={option.key}
                      onPress={() => setDraftSystem(option.value)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      className={`min-h-[36px] px-3 py-1.5 rounded-full border justify-center ${
                        isActive
                          ? 'bg-gold border-gold'
                          : 'bg-bg-panel border-border'
                      }`}
                    >
                      <Text
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          isActive ? 'text-on-gold' : 'text-text-muted'
                        }`}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </FilterSubmenu>

            <FilterSubmenu
              title="Tags"
              badge={draftTags.length > 0 ? String(draftTags.length) : null}
              expanded={tagsExpanded}
              onToggle={() => setTagsExpanded((prev) => !prev)}
              testID="submenu-tags"
            >
              {mergedTags.length === 0 ? (
                <Text className="text-xs text-text-muted font-body">
                  Nenhuma tag disponível no momento.
                </Text>
              ) : (
                <>
                  <View className="flex-row items-center justify-between mb-3">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                      Combinar:
                    </Text>
                    <View className="flex-row bg-bg-panel border border-border rounded-card p-0.5">
                      {TAG_MODE_OPTIONS.map((option) => {
                        const active = draftTagMode === option.key;
                        return (
                          <Pressable
                            key={option.key}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => setDraftTagMode(option.key)}
                            hitSlop={6}
                            className={`px-3 py-1 rounded-lg ${
                              active ? 'bg-gold' : ''
                            }`}
                          >
                            <Text
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                active ? 'text-on-gold' : 'text-text-muted'
                              }`}
                            >
                              {option.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View className="flex-row flex-wrap gap-2">
                    {mergedTags.map((tag) => (
                      <Tag
                        key={tag.key}
                        active={draftTags.includes(tag.name)}
                        onPress={() => toggleDraftTag(tag.name)}
                      >
                        {tag.name}
                      </Tag>
                    ))}
                  </View>
                </>
              )}
            </FilterSubmenu>
          </ScrollView>

          <SafeAreaView edges={['bottom']}>
            <View className="border-t border-border px-5 pt-3 pb-4 flex-row gap-3">
              <Button
                variant="ghost"
                className="flex-1 min-h-[44px]"
                testID="filter-menu-clear"
                onPress={onClear}
              >
                Limpar filtros
              </Button>
              <Button
                variant="gold"
                className="flex-1 min-h-[44px]"
                testID="filter-menu-apply"
                onPress={() =>
                  onApply({
                    system: draftSystem,
                    tags: draftTags,
                    tagMode: draftTagMode,
                  })
                }
              >
                Aplicar filtros
              </Button>
            </View>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}
