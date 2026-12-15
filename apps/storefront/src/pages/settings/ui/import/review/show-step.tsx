'use client';

import { useState } from 'react';
import { Spinner, toast } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ChevronRight } from 'lucide-react';
import { mediaIdentity } from '@/entities/media';
import { libraryApi, type ImportReviewShow } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { MediaRow, SWITCH_LIST } from '@/shared/ui';
import { formatOwnRating } from '@/pages/settings/lib/import/rating-label';
import { useImportedShowWatching } from '@/pages/settings/model/import/imported-show-watching';
import {
  useDismissReviewItem,
  useMarkShowsWatched,
} from '@/pages/settings/model/import/review/review-queries';
import type { ReviewFlow } from '@/pages/settings/model/import/review/use-review-flow';
import { LIST_ROW } from '@/pages/settings/ui/settings-card';
import { WatchSheet } from '../watch-sheet';
import { LaterButton } from './later-button';
import { toRatedShow } from './review-show';
import { StepText } from './step-text';

type Choice = 'watchedAll' | 'stoppedAt' | 'notStarted';
const CHOICES: readonly Choice[] = ['watchedAll', 'stoppedAt', 'notStarted'];
const HINTS = {
  watchedAll: 'watchedAllHint',
  stoppedAt: 'stoppedAtHint',
  notStarted: 'notStartedHint',
} as const;

interface ShowStepProps {
  item: ImportReviewShow;
  flow: ReviewFlow;
  isDesktop: boolean;
}

export function ShowStep({ item, flow, isDesktop }: ShowStepProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.review.show;
  const show = toRatedShow(item);
  const watching = useImportedShowWatching();
  const markWatched = useMarkShowsWatched();
  const dismiss = useDismissReviewItem();
  const [busy, setBusy] = useState<Choice | null>(null);
  const failed = () => {
    setBusy(null);
    toast.danger(copy.failed);
  };
  const resolved = () => flow.resolve([item.itemId]);
  const finish = () => dismiss.mutateAsync(item.itemId).then(resolved, failed);

  const choose = (choice: Choice) => {
    if (busy) return;
    if (choice === 'stoppedAt') {
      watching.open(show);
      return;
    }
    setBusy(choice);
    if (choice === 'watchedAll') {
      void markWatched.mutateAsync([item.itemId]).then(resolved, failed);
      return;
    }
    void libraryApi.setState(item.mediaItemId, 'planned', 'show').then(finish, failed);
  };

  const note =
    show.score === undefined
      ? copy.unrated
      : interpolate(copy.rated, { score: formatOwnRating(locale, show.score) });

  return (
    <>
      <StepText title={copy.title} text={note} isDesktop={isDesktop} />
      <MediaRow
        title={show.title}
        identity={mediaIdentity({ type: 'show', year: show.year }, dict)}
        imageUrl={show.imageUrl}
      />
      <ul className={SWITCH_LIST}>
        {CHOICES.map((choice) => (
          <li key={choice}>
            <button
              type="button"
              onClick={() => choose(choice)}
              disabled={busy !== null}
              className={cn(
                LIST_ROW,
                'min-h-15 py-2.5 text-start outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60',
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-bold">{copy[choice]}</span>
                <span className="text-[13px] text-muted">{copy[HINTS[choice]]}</span>
              </span>
              {busy === choice ? (
                <Spinner size="sm" />
              ) : (
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <LaterButton onPress={() => flow.postpone(item.itemId)} isDesktop={isDesktop} />
      {watching.openShow ? (
        <WatchSheet
          key={watching.openShow.mediaItemId}
          show={watching.openShow}
          onMark={(marked, mark) => {
            if (mark.kind === 'notStarted') {
              watching.close();
              choose('notStarted');
              return;
            }
            void watching.markWatching(marked, mark).then(finish);
          }}
          onClose={watching.close}
        />
      ) : null}
    </>
  );
}
