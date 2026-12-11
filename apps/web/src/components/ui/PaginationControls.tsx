import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@master-sheet/ui/button';

interface PaginationControlsProps {
  page: number;
  totalPages: number;
  summary: string;
  previousLabel?: string;
  nextLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function PaginationControls({
  page,
  totalPages,
  summary,
  previousLabel = 'Previous',
  nextLabel = 'Next',
  onPageChange,
}: PaginationControlsProps) {
  if (totalPages <= 1 && page <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-3 mt-8">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        <ChevronLeft size={14} /> {previousLabel}
      </Button>
      <span className="text-xs text-text-muted">{summary}</span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        {nextLabel} <ChevronRight size={14} />
      </Button>
    </div>
  );
}
