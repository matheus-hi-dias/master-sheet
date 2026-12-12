import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ModalProps,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { X } from 'lucide-react-native';
import { colors } from '@/lib/colors';

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  onCloseButtonPress?: () => void;
  animationType?: ModalProps['animationType'];
  showHandle?: boolean;
  headerLeft: React.ReactNode;
  headerClassName?: string;
  backdropTestID?: string;
  backdropAccessibilityLabel?: string;
  closeTestID?: string;
  closeAccessibilityLabel?: string;
  closeButtonClassName?: string;
  scrollContentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared React Native bottom-sheet modal shell with backdrop dismissal,
 * header row, scrollable body, and optional pinned footer.
 */
export function BottomSheetModal({
  visible,
  onClose,
  onCloseButtonPress,
  animationType = 'slide',
  showHandle = false,
  headerLeft,
  headerClassName = 'flex-row items-center justify-between px-5 pb-2',
  backdropTestID,
  backdropAccessibilityLabel,
  closeTestID,
  closeAccessibilityLabel,
  closeButtonClassName = 'p-1.5 active:opacity-60',
  scrollContentContainerStyle,
  keyboardShouldPersistTaps,
  footer,
  children,
}: BottomSheetModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType={animationType}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-end bg-black/60"
      >
        <Pressable
          accessibilityRole={backdropAccessibilityLabel ? 'button' : undefined}
          accessibilityLabel={backdropAccessibilityLabel}
          testID={backdropTestID}
          className="absolute inset-0"
          onPress={onClose}
        />

        <View className="bg-bg-panel border-t border-border rounded-t-3xl max-h-[85%]">
          {showHandle ? (
            <View className="items-center py-2.5">
              <View className="w-10 h-1 rounded-full bg-border" />
            </View>
          ) : null}

          <View className={headerClassName}>
            {headerLeft}
            <Pressable
              onPress={onCloseButtonPress ?? onClose}
              hitSlop={8}
              accessibilityRole={closeAccessibilityLabel ? 'button' : undefined}
              accessibilityLabel={closeAccessibilityLabel}
              testID={closeTestID}
              className={closeButtonClassName}
            >
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={scrollContentContainerStyle}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          >
            {children}
          </ScrollView>

          {footer}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
