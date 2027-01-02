'use client';

import { useState } from 'react';
import { Spinner, toast } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ChevronRight } from 'lucide-react';
import { mediaIdentity } from '@/entities/media';
import type { ImportReviewShow } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { MediaRow, SWITCH_LIST } from '@/shared/ui';
import { formatOwnRating } from '@/pages/settings/lib/import/rating-label';
import {
  useImportedShowWatching,
  type WatchMark,
} from '@/pages/settings/model/import/imported-show-watching';
import type { RatedShow } from '@/pages/settings/model/import/rated-shows';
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
  const resolved = () => flow.resolve([item.itemId]);
  const fail = () => {
    setBusy(null);
    toast.danger(copy.failed);
  };
  const finishIf = (isDone: boolean) => {
    if (!isDone) {
      setBusy(null);
      return;
    }
    void dismiss.mutateAsync(item.itemId).then(resolved, fail);
  };

  const choose = (choice: Choice) => {
    if (busy) return;
    if (choice === 'stoppedAt') {
      watching.open(show);
      return;
    }
    setBusy(choice);
    if (choice === 'watchedAll') {
      void markWatched.mutateAsync([item.itemId]).then(resolved, fail);
      return;
    }
    void watching.markPlanned(show).then(finishIf);
  };

  const onMark = (marked: RatedShow, mark: WatchMark) => {
    if (mark.kind === 'notStarted') {
      watching.close();
      choose('notStarted');
      return;
    }
    setBusy('stoppedAt');
    void watching.markWatching(marked, mark).then(finishIf);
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
              aria-disabled={busy !== null}
              aria-busy={busy === choice}
              className={cn(
                LIST_ROW,
                'min-h-15 py-2.5 text-start outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-60',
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
      <LaterButton
        onPress={() => flow.postpone(item.itemId)}
        isDisabled={busy !== null}
        isDesktop={isDesktop}
      />
      {watching.openShow ? (
        <WatchSheet
          key={watching.openShow.mediaItemId}
          show={watching.openShow}
          onMark={onMark}
          onClose={watching.close}
        />
      ) : null}
    </>
  );
}
