import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface AsyncListStateProps {
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  errorTitle: string;
  errorSubtitle: string;
  emptyIcon: ReactNode;
  emptyTitle: string;
  emptySubtitle: string;
  emptyAction?: ReactNode;
  children: ReactNode;
}

export function AsyncListState({
  isLoading,
  isError,
  isEmpty,
  errorTitle,
  errorSubtitle,
  emptyIcon,
  emptyTitle,
  emptySubtitle,
  emptyAction,
  children,
}: AsyncListStateProps) {
  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 rounded-full border-4 border-gold border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-danger/50 rounded-card bg-bg-panel/50">
        <AlertTriangle size={48} className="text-danger mb-4 animate-pulse" />
        <h3 className="font-display font-bold text-lg text-danger mb-1">
          {errorTitle}
        </h3>
        <p className="text-sm text-text-muted">{errorSubtitle}</p>
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-border rounded-card bg-bg-panel/50">
        {emptyIcon}
        <h3 className="font-display font-bold text-lg text-text-main mb-1">
          {emptyTitle}
        </h3>
        <p className="text-sm text-text-muted mb-4">{emptySubtitle}</p>
        {emptyAction}
      </div>
    );
  }

  return <>{children}</>;
}
