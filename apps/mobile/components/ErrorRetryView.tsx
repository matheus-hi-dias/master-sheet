import React from 'react';
import { Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { colors } from '@/lib/colors';

interface ErrorRetryViewProps {
  title: string;
  message: string;
  refreshing: boolean;
  onRetry: () => void;
}

export function ErrorRetryView({
  title,
  message,
  refreshing,
  onRetry,
}: ErrorRetryViewProps) {
  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRetry}
          tintColor={colors.gold}
          colors={[colors.gold]}
        />
      }
    >
      <AlertTriangle size={48} color="#e74c3c" className="mb-3 animate-pulse" />
      <Text className="font-display font-bold text-base text-danger text-center mb-1">
        {title}
      </Text>
      <Text className="text-xs text-text-muted text-center mb-4">
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        className="border border-gold bg-gold/10 px-4 py-2.5 rounded-card active:opacity-70"
      >
        <Text className="text-gold text-xs font-bold uppercase tracking-widest">
          Tentar novamente
        </Text>
      </Pressable>
    </ScrollView>
  );
}
