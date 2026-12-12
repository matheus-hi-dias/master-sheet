import React, { useEffect } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react-native';
import { colors } from '@/lib/colors';
import { formatApiError } from '@/lib/i18n/pt-BR';
import {
  mobileOfflineQueue,
  useMobileOfflineSnapshot,
} from '@/lib/offlineQueue';

export function MobileOfflineSyncBridge() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const offReconciled = mobileOfflineQueue.onReconciled(
      ({ mutation, result }) => {
        queryClient.setQueryData(['sheet', mutation.resourceId], result);
        void queryClient.invalidateQueries({ queryKey: ['mobile-sheets'] });
      },
    );

    const offRejected = mobileOfflineQueue.onRejected(({ mutation, error }) => {
      void queryClient.invalidateQueries({
        queryKey: ['sheet', mutation.resourceId],
      });
      Alert.alert(
        'Conflito de sincronização',
        formatApiError(
          error,
          'Uma alteração offline foi rejeitada e revertida.',
        ),
      );
    });

    return () => {
      offReconciled();
      offRejected();
    };
  }, [queryClient]);

  return null;
}

export function MobileSyncStatusBanner() {
  const { isOnline, isSyncing, pendingCount, lastError } =
    useMobileOfflineSnapshot();

  if (isOnline && !isSyncing && pendingCount === 0 && !lastError) {
    return null;
  }

  const queueText =
    pendingCount === 1
      ? '1 alteração pendente'
      : `${pendingCount} alterações pendentes`;

  const bannerTone = !isOnline
    ? 'border-warning/30 bg-warning/10'
    : isSyncing
      ? 'border-gold/30 bg-gold/10'
      : 'border-danger/30 bg-danger/10';

  const statusHeading = !isOnline
    ? 'Modo offline'
    : isSyncing
      ? 'Sincronizando alterações...'
      : pendingCount > 0
        ? queueText
        : lastError || 'Erro de sincronização';

  const showRetryButton =
    !isSyncing && (pendingCount > 0 || Boolean(lastError));

  return (
    <View
      testID="mobile-sync-banner"
      className={`px-4 py-2.5 border-b flex-row items-center justify-between gap-2 ${bannerTone}`}
    >
      <View className="flex-row items-center flex-1 gap-2">
        {!isOnline ? (
          <WifiOff size={15} color={colors.warning} />
        ) : isSyncing ? (
          <RefreshCw size={15} color={colors.gold} />
        ) : (
          <AlertTriangle size={15} color={colors.danger} />
        )}
        <View className="flex-1">
          <Text
            className={`text-xs font-bold ${
              !isOnline
                ? 'text-warning'
                : isSyncing
                  ? 'text-gold'
                  : 'text-danger'
            }`}
          >
            {statusHeading}
          </Text>
          {(!isOnline || isSyncing) && pendingCount > 0 ? (
            <Text className="text-[11px] text-text-main">{queueText}</Text>
          ) : null}
        </View>
      </View>

      {showRetryButton ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tentar novamente"
          onPress={() => void mobileOfflineQueue.retryNow()}
          className="min-h-[36px] px-3 py-1.5 rounded-card border border-border bg-bg-card flex-row items-center gap-1.5 active:opacity-70"
        >
          <RefreshCw size={12} color={colors.gold} />
          <Text className="text-[11px] font-bold text-gold">
            Tentar novamente
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
