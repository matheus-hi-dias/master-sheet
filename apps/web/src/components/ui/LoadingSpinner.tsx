import { cn } from '../../lib/utils';

interface LoadingSpinnerProps {
  className?: string;
}

export function LoadingSpinner({ className }: LoadingSpinnerProps) {
  return (
    <div className={cn('flex justify-center py-20', className)}>
      <div className="w-8 h-8 rounded-full border-4 border-gold border-t-transparent animate-spin" />
    </div>
  );
}
