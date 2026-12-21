'use client';

import { toast } from '@heroui/react';
import { MediaPoster } from '@/entities/media';
import type { ImportReviewShow } from '@/shared/api';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { useMarkShowsWatched } from '@/pages/settings/model/import/review/review-queries';
import type { ReviewFlow } from '@/pages/settings/model/import/review/use-review-flow';
import { WizardActions } from '../wizard-actions';
import { StepText } from './step-text';

const SHOWN_POSTERS = 5;

interface ShowsIntroStepProps {
  shows: readonly ImportReviewShow[];
  flow: ReviewFlow;
  isDesktop: boolean;
}

export function ShowsIntroStep({ shows, flow, isDesktop }: ShowsIntroStepProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.review;
  const markWatched = useMarkShowsWatched();
  const ids = shows.map((show) => show.itemId);

  const watchAll = () =>
    void markWatched.mutateAsync(ids).then(
      () => flow.resolve(ids),
      () => toast.danger(copy.show.failed),
    );

  return (
    <>
      <StepText
        title={copy.showsIntro.title}
        text={interpolate(copy.showsIntro.text, {
          shows: formatCount(shows.length, copy.showsCount, locale),
        })}
        isDesktop={isDesktop}
      />
      <ul aria-hidden className="flex gap-2 overflow-hidden">
        {shows.slice(0, SHOWN_POSTERS).map((show) => (
          <li key={show.itemId} className="shrink-0">
            <MediaPoster type="show" posterUrl={show.poster?.thumb} size="list" />
          </li>
        ))}
      </ul>
      <WizardActions
        primary={{
          label: interpolate(copy.showsIntro.all, { count: shows.length }),
          onPress: watchAll,
          isPending: markWatched.isPending,
        }}
        secondary={{
          label: copy.showsIntro.oneByOne,
          onPress: flow.startShows,
          isDisabled: markWatched.isPending,
        }}
        isPinned={false}
      />
    </>
  );
}
