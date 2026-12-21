'use client';

import { Check } from 'lucide-react';
import type { AuthorProgress } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import {
  isAhead,
  progressLabel,
  showsProgress,
} from '@/widgets/media-reviews/model/progress/progress';
import { useReviewsActions } from '../reviews-context';

export function ProgressBadge({ progress }: { progress: AuthorProgress | null }) {
  const { dict } = useTranslation();
  const { media, viewerProgress } = useReviewsActions();
  if (!progress || !showsProgress(progress, viewerProgress)) return null;

  const { full, short, spoken } = progressLabel(progress, media.type, dict);
  const warnsOfSpoilers = !progress.finished && isAhead(progress, viewerProgress);

  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-default px-2 text-xs font-semibold whitespace-nowrap text-foreground/75 tabular-nums">
      {progress.finished ? <Check aria-hidden className="size-3" strokeWidth={3} /> : null}
      <span aria-hidden className="@max-[17rem]:hidden">
        {full}
      </span>
      <span aria-hidden className="hidden @max-[17rem]:inline">
        {short}
      </span>
      <span className="sr-only">
        {warnsOfSpoilers ? `${spoken}. ${dict.reviews.progress.ahead}` : spoken}
      </span>
    </span>
  );
}
