import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@master-sheet/ui/button';
import { formatApiError } from '../../lib/i18n/pt-BR';
import { useWebOfflineSnapshot, webOfflineQueue } from '../../lib/offlineQueue';

export function WebOfflineSyncBridge() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubReconciled = webOfflineQueue.onReconciled(
      ({ mutation, result }) => {
        queryClient.setQueryData(['sheet', mutation.resourceId], result);
        void queryClient.invalidateQueries({ queryKey: ['sheets'] });
      },
    );

    const unsubRejected = webOfflineQueue.onRejected(({ mutation, error }) => {
      void queryClient.invalidateQueries({
        queryKey: ['sheet', mutation.resourceId],
      });
      toast.error(
        formatApiError(
          error,
          'Conflito ao sincronizar alteração — dados revertidos.',
        ),
      );
    });

    return () => {
      unsubReconciled();
      unsubRejected();
    };
  }, [queryClient]);

  return null;
}

export function WebSyncStatusBanner() {
  const snapshot = useWebOfflineSnapshot();

  if (
    snapshot.isOnline &&
    !snapshot.isSyncing &&
    snapshot.pendingCount === 0 &&
    !snapshot.lastError
  ) {
    return null;
  }

  const pendingLabel =
    snapshot.pendingCount === 1
      ? '1 alteração na fila'
      : `${snapshot.pendingCount} alterações na fila`;

  if (!snapshot.isOnline) {
    return (
      <div
        role="status"
        data-testid="web-sync-banner"
        className="w-full border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-warning flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2">
          <WifiOff size={14} className="shrink-0" />
          <span className="font-semibold">Sem conexão</span>
          {snapshot.pendingCount > 0 && (
            <span className="text-text-main">· {pendingLabel}</span>
          )}
        </div>
        {snapshot.pendingCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void webOfflineQueue.retryNow()}
          >
            <RefreshCw size={12} /> Tentar novamente
          </Button>
        )}
      </div>
    );
  }

  if (snapshot.isSyncing) {
    return (
      <div
        role="status"
        data-testid="web-sync-banner"
        className="w-full border-b border-gold/30 bg-gold/10 px-4 py-2 text-xs text-gold flex items-center gap-2"
      >
        <RefreshCw size={14} className="animate-spin shrink-0" />
        <span className="font-semibold">Sincronizando alterações...</span>
        {snapshot.pendingCount > 0 && (
          <span className="text-text-main">· {pendingLabel}</span>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid="web-sync-banner"
      className="w-full border-b border-danger/30 bg-danger/10 px-4 py-2 text-xs text-danger flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle size={14} className="shrink-0" />
        <span className="font-semibold">
          {snapshot.pendingCount > 0
            ? `${pendingLabel} aguardando sincronização`
            : snapshot.lastError || 'Falha na sincronização'}
        </span>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => void webOfflineQueue.retryNow()}
      >
        <RefreshCw size={12} /> Tentar novamente
      </Button>
    </div>
  );
}
