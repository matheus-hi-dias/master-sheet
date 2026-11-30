import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Plus, Tag as TagIcon, X } from 'lucide-react-native';
import { normalizeTagName, normalizeTags } from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { apiClient } from '@/lib/apiClient';
import { colors } from '@/lib/colors';

interface SheetTagsModalProps {
  visible: boolean;
  tags: string[];
  saving?: boolean;
  onClose: () => void;
  onSave: (nextTags: string[]) => void;
}

export function SheetTagsModal({
  visible,
  tags,
  saving = false,
  onClose,
  onSave,
}: SheetTagsModalProps) {
  const [draftTags, setDraftTags] = useState<string[]>(tags);
  const [input, setInput] = useState('');

  useEffect(() => {
    if (visible) {
      setDraftTags(normalizeTags(tags));
      setInput('');
    }
  }, [visible, tags]);

  const normalizedInput = normalizeTagName(input);

  const { data: suggestions = [] } = useQuery({
    queryKey: ['tags', 'sheet', normalizedInput],
    enabled: visible,
    queryFn: () =>
      apiClient.tags.list({
        scope: 'sheet',
        search: normalizedInput || undefined,
      }),
  });

  const availableSuggestions = suggestions.filter(
    (s) => !draftTags.includes(s.name),
  );

  const addTag = (raw: string) => {
    const next = normalizeTags([...draftTags, raw]).slice(0, 20);
    setDraftTags(next);
    setInput('');
  };

  const removeTag = (name: string) => {
    setDraftTags((prev) => prev.filter((item) => item !== name));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end bg-black/60">
        <Pressable className="absolute inset-0" onPress={onClose} />
        <View className="bg-bg-panel border-t border-border rounded-t-3xl max-h-[82%] p-5">
          <View className="flex-row items-center mb-4">
            <TagIcon size={16} color={colors.gold} />
            <Text className="ml-2 font-display font-bold text-sm text-text-main uppercase tracking-widest">
              Tags Privadas da Ficha
            </Text>
            <Pressable onPress={onClose} className="ml-auto p-1" hitSlop={8}>
              <X size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <View className="flex-row items-center gap-2 mb-4">
            <TextInput
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => {
                if (normalizedInput) addTag(normalizedInput);
              }}
              placeholder="Nova tag (ex: campanha, boss)..."
              placeholderTextColor={colors.textMuted}
              maxLength={32}
              autoCapitalize="none"
              className="flex-1 bg-bg-card border border-border rounded-card px-3 py-2.5 text-sm text-text-main"
            />
            <Pressable
              disabled={!normalizedInput}
              onPress={() => {
                if (normalizedInput) addTag(normalizedInput);
              }}
              className={`px-3.5 py-2.5 rounded-card flex-row items-center ${
                normalizedInput ? 'bg-gold' : 'bg-bg-card border border-border'
              }`}
            >
              <Plus
                size={16}
                color={normalizedInput ? colors.onGold : colors.textMuted}
              />
              <Text
                className={`ml-1 text-xs font-bold uppercase tracking-wider ${
                  normalizedInput ? 'text-on-gold' : 'text-text-muted'
                }`}
              >
                Add
              </Text>
            </Pressable>
          </View>

          <ScrollView className="max-h-72">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-2">
              Tags atuais ({draftTags.length}/20)
            </Text>
            {draftTags.length === 0 ? (
              <Text className="text-xs text-text-muted mb-4">
                Nenhuma tag adicionada ainda.
              </Text>
            ) : (
              <View className="flex-row flex-wrap gap-2 mb-4">
                {draftTags.map((tag) => (
                  <Tag
                    key={tag}
                    active
                    onPress={() => removeTag(tag)}
                    accessibilityLabel={`Remover tag ${tag}`}
                  >
                    {tag} ×
                  </Tag>
                ))}
              </View>
            )}

            {availableSuggestions.length > 0 && (
              <>
                <Text className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-2">
                  Sugestões das suas fichas
                </Text>
                <View className="flex-row flex-wrap gap-2 mb-4">
                  {availableSuggestions.map((suggestion) => (
                    <Tag
                      key={suggestion.id}
                      onPress={() => addTag(suggestion.name)}
                    >
                      + {suggestion.name}
                    </Tag>
                  ))}
                </View>
              </>
            )}
          </ScrollView>

          <View className="flex-row gap-3 pt-3 border-t border-border">
            <Pressable
              onPress={onClose}
              className="flex-1 py-3 rounded-card border border-border items-center"
            >
              <Text className="text-xs font-bold uppercase tracking-widest text-text-muted">
                Cancelar
              </Text>
            </Pressable>
            <Pressable
              disabled={saving}
              onPress={() => onSave(draftTags)}
              className="flex-1 py-3 rounded-card bg-gold items-center"
            >
              <Text className="text-xs font-bold uppercase tracking-widest text-on-gold">
                {saving ? 'Salvando...' : 'Salvar Tags'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
