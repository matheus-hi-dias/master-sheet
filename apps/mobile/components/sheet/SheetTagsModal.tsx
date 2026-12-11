import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Tag as TagIcon, X } from 'lucide-react-native';
import {
  appendNormalizedTag,
  normalizeTagName,
  normalizeTags,
  removeNormalizedTag,
} from '@master-sheet/contracts';
import { Tag } from '@master-sheet/ui/tag';
import { colors } from '@/lib/colors';
import { useTagSuggestions } from '../../hooks/useTagSuggestions';

interface SheetTagsModalProps {
  visible: boolean;
  tags: string[];
  saving?: boolean;
  onClose: () => void;
  onSave: (nextTags: string[]) => void;
}

function SheetTagsModalContent({
  initialTags,
  saving,
  onClose,
  onSave,
}: {
  initialTags: string[];
  saving: boolean;
  onClose: () => void;
  onSave: (nextTags: string[]) => void;
}) {
  const [draftTags, setDraftTags] = useState<string[]>(() =>
    normalizeTags(initialTags),
  );
  const [input, setInput] = useState('');

  const normalizedInput = normalizeTagName(input);

  const availableSuggestions = useTagSuggestions(
    'sheet',
    normalizedInput,
    draftTags,
    true,
  );

  const addTag = (raw: string) => {
    setDraftTags((prev) => appendNormalizedTag(prev, raw));
    setInput('');
  };

  const removeTag = (name: string) => {
    setDraftTags((prev) => removeNormalizedTag(prev, name));
  };

  return (
    <SafeAreaView className="flex-1 bg-bg-app">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 px-5 py-4"
      >
        <View className="flex-row items-center pb-4 mb-4 border-b border-border">
          <TagIcon size={16} color={colors.gold} />
          <Text className="ml-2 font-display font-bold text-sm text-text-main uppercase tracking-widest">
            Tags Privadas da Ficha
          </Text>
          <Pressable onPress={onClose} className="ml-auto p-1" hitSlop={8}>
            <X size={20} color={colors.textMuted} />
          </Pressable>
        </View>

        <View className="flex-row items-center gap-2 mb-5">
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
            autoFocus
            className="flex-1 bg-bg-card border border-border rounded-card px-3 py-2.5 text-sm text-text-main"
          />
          <Pressable
            disabled={!normalizedInput}
            onPress={() => {
              if (normalizedInput) addTag(normalizedInput);
            }}
            className={`min-h-[44px] px-3.5 rounded-card flex-row items-center justify-center ${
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
              Adicionar
            </Text>
          </Pressable>
        </View>

        <ScrollView className="flex-1">
          <Text className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-2">
            Tags atuais ({draftTags.length}/20)
          </Text>
          {draftTags.length === 0 ? (
            <Text className="text-xs text-text-muted mb-5">
              Nenhuma tag adicionada ainda.
            </Text>
          ) : (
            <View className="flex-row flex-wrap gap-2 mb-5">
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

        <View className="flex-row gap-3 pt-4 border-t border-border">
          <Pressable
            onPress={onClose}
            className="flex-1 min-h-[44px] py-3 rounded-card border border-border items-center justify-center"
          >
            <Text className="text-xs font-bold uppercase tracking-widest text-text-muted">
              Cancelar
            </Text>
          </Pressable>
          <Pressable
            disabled={saving}
            onPress={() => onSave(draftTags)}
            className="flex-1 min-h-[44px] py-3 rounded-card bg-gold items-center justify-center"
          >
            <Text className="text-xs font-bold uppercase tracking-widest text-on-gold">
              {saving ? 'Salvando...' : 'Salvar Tags'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function SheetTagsModal({
  visible,
  tags,
  saving = false,
  onClose,
  onSave,
}: SheetTagsModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <SheetTagsModalContent
          initialTags={tags}
          saving={saving}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </Modal>
  );
}
