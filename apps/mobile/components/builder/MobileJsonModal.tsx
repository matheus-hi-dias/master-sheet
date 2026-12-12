import React, { useEffect, useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Share2,
  TriangleAlert,
} from 'lucide-react-native';
import {
  formatValidationIssues,
  type TemplateStructure,
} from '@master-sheet/contracts';
import { parseTemplateStructure } from '@master-sheet/sheet-engine/structure-editor';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { colors } from '@/lib/colors';
import { translate } from '@/lib/i18n/pt-BR';

type JsonModalMode = 'export' | 'import';

interface MobileJsonModalProps {
  visible: boolean;
  initialMode?: JsonModalMode;
  structure: TemplateStructure;
  onClose: () => void;
  onImport: (structure: TemplateStructure) => void;
}

export function MobileJsonModal({
  visible,
  initialMode = 'export',
  structure,
  onClose,
  onImport,
}: MobileJsonModalProps) {
  const [mode, setMode] = useState<JsonModalMode>(initialMode);
  const [importText, setImportText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const exportedJson = JSON.stringify(structure, null, 2);

  useEffect(() => {
    if (visible) {
      setMode(initialMode);
      setImportText('');
      setErrors([]);
      setCopied(false);
    }
  }, [initialMode, visible]);

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(exportedJson);
      setCopied(true);
      setErrors([]);
    } catch {
      setErrors(['Não foi possível copiar para a área de transferência.']);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: exportedJson,
        title: 'template-structure.json',
      });
    } catch {
      setErrors(['Não foi possível compartilhar o JSON.']);
    }
  };

  const handlePaste = async () => {
    try {
      const pasted = await Clipboard.getStringAsync();
      setImportText(pasted);
      setErrors([]);
    } catch {
      setErrors(['Não foi possível ler a área de transferência.']);
    }
  };

  const handleValidateAndImport = () => {
    const result = parseTemplateStructure(importText);
    if (!result.ok) {
      setErrors(formatValidationIssues(result.issues, translate));
      return;
    }
    setErrors([]);
    onImport(result.value);
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      showHandle
      closeAccessibilityLabel="Fechar JSON"
      headerLeft={
        <View className="flex-row items-center gap-2">
          <Code2 size={16} color={colors.gold} />
          <Text className="font-display font-bold text-sm uppercase tracking-widest text-text-main">
            JSON da estrutura
          </Text>
        </View>
      }
      scrollContentContainerStyle={{
        paddingHorizontal: 20,
        paddingBottom: 16,
      }}
      keyboardShouldPersistTaps="handled"
      footer={
        <View className="px-5 py-3 border-t border-border flex-row items-center gap-2">
          {mode === 'export' ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleCopy()}
                className="flex-1 bg-gold py-2.5 px-3 rounded-card flex-row items-center justify-center gap-1.5 active:bg-gold-dim"
              >
                {copied ? (
                  <Check size={15} color={colors.onGold} />
                ) : (
                  <Copy size={15} color={colors.onGold} />
                )}
                <Text className="text-on-gold font-bold text-xs uppercase tracking-wider">
                  {copied ? 'Copiado!' : 'Copiar'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleShare()}
                className="py-2.5 px-3.5 rounded-card border border-border bg-bg-card flex-row items-center justify-center gap-1.5 active:border-gold"
              >
                <Share2 size={15} color={colors.gold} />
                <Text className="text-gold font-bold text-xs uppercase tracking-wider">
                  Compartilhar
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handlePaste()}
                className="py-2.5 px-3 rounded-card border border-border bg-bg-card flex-row items-center justify-center gap-1.5 active:border-gold"
              >
                <ClipboardPaste size={15} color={colors.gold} />
                <Text className="text-gold font-bold text-xs uppercase tracking-wider">
                  Colar
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={handleValidateAndImport}
                className="flex-1 bg-gold py-2.5 px-3 rounded-card items-center justify-center active:bg-gold-dim"
              >
                <Text className="text-on-gold font-bold text-xs uppercase tracking-wider">
                  Validar e importar
                </Text>
              </Pressable>
            </>
          )}
        </View>
      }
    >
      <View className="flex-row gap-2 mb-3">
        {(['export', 'import'] as const).map((tab) => {
          const active = mode === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="button"
              onPress={() => {
                setMode(tab);
                setErrors([]);
              }}
              className={`flex-1 py-2 rounded-card border items-center ${
                active
                  ? 'bg-gold border-gold'
                  : 'bg-bg-card border-border active:border-gold/50'
              }`}
            >
              <Text
                className={`text-xs font-bold uppercase tracking-wider ${
                  active ? 'text-on-gold' : 'text-text-muted'
                }`}
              >
                {tab === 'export' ? 'Exportar' : 'Importar'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text className="text-xs text-text-muted mb-2">
        {mode === 'export'
          ? 'Estrutura completa em JSON pronta para copiar ou compartilhar.'
          : 'Cole um JSON de estrutura válido. Isso substituirá abas, seções e campos atuais.'}
      </Text>

      <TextInput
        value={mode === 'export' ? exportedJson : importText}
        onChangeText={
          mode === 'import'
            ? (next) => {
                setImportText(next);
                setErrors([]);
              }
            : undefined
        }
        editable={mode === 'import'}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        textAlignVertical="top"
        placeholder={mode === 'import' ? '{"system": "dnd5e", ...}' : undefined}
        placeholderTextColor={colors.textMuted}
        style={{ fontFamily: 'monospace' }}
        className="min-h-[200px] max-h-[300px] bg-bg-card border border-border rounded-card p-3 text-xs text-text-main"
      />

      {errors.length > 0 ? (
        <View className="mt-3 bg-danger/10 border border-danger/40 rounded-card p-3 gap-1">
          {errors.map((message, index) => (
            <View key={index} className="flex-row items-start gap-1.5">
              <TriangleAlert size={13} color={colors.danger} />
              <Text className="text-xs text-danger flex-1">{message}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </BottomSheetModal>
  );
}
