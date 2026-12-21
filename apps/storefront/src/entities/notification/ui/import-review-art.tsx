import { ArrowDownToLine } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { MEDIA_ROW_POSTER } from '@/shared/ui';

export function ImportReviewArt() {
  return (
    <span
      aria-hidden
      className={cn(
        'poster-outline flex shrink-0 items-center justify-center bg-default text-accent',
        MEDIA_ROW_POSTER,
      )}
    >
      <ArrowDownToLine className="size-6.5" strokeWidth={2} />
    </span>
  );
}
