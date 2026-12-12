import React from 'react';
import { TextInput } from 'react-native';
import { colors } from '@/lib/colors';

interface SheetTextInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  numberOfLines?: number;
  className?: string;
  textAlignVertical?: 'auto' | 'top' | 'bottom' | 'center';
}

export function SheetTextInput({
  value,
  onChangeText,
  placeholder,
  maxLength,
  multiline = false,
  numberOfLines,
  className = '',
  textAlignVertical,
}: SheetTextInputProps) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      maxLength={maxLength}
      multiline={multiline}
      numberOfLines={numberOfLines}
      textAlignVertical={textAlignVertical}
      className={`bg-bg-panel border border-border rounded-card px-3 py-2.5 text-text-main font-body text-sm ${className}`.trim()}
    />
  );
}
