'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@heroui/react';
import { DESKTOP_MEDIA_QUERY, IMPORT_ROUTE } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { useImportReview } from '@/pages/settings/model/import/review/review-queries';
import type { ReviewStep } from '@/pages/settings/model/import/review/review-flow';
import {
  useReviewFlow,
  type ReviewFlow,
} from '@/pages/settings/model/import/review/use-review-flow';
import { SectionHeader } from '@/pages/settings/ui/settings-headers';
import { SettingsShell, useShellHeader } from '@/pages/settings/ui/settings-shell';
import { MissingStep } from './missing-step';
import { ReviewDone } from './review-done';
import { ReviewOverview } from './review-overview';
import { ReviewProgress } from './review-progress';
import { ReviewSkeleton } from './review-skeleton';
import { ShowStep } from './show-step';
import { ShowsIntroStep } from './shows-intro-step';

type View = 'flow' | 'all';

function useStepLabel(step: ReviewStep | undefined): string | undefined {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review;
  if (!step) return undefined;
  if (step.kind === 'missing') {
    return interpolate(copy.missingProgress, { position: step.position, total: step.total });
  }
  const count = step.kind === 'showsIntro' ? step.shows.length : 1;
  return interpolate(copy.showsProgress, { count });
}

function CurrentStep({ flow, isDesktop }: { flow: ReviewFlow; isDesktop: boolean }) {
  const { dict } = useTranslation();
  const { step } = flow;
  if (flow.total === 0) {
    return <p className="text-[15px] text-muted">{dict.settings.import.review.overview.empty}</p>;
  }
  if (!step) return <ReviewDone flow={flow} isDesktop={isDesktop} />;
  if (step.kind === 'missing') {
    return (
      <MissingStep key={step.item.itemId} item={step.item} flow={flow} isDesktop={isDesktop} />
    );
  }
  if (step.kind === 'showsIntro') {
    return <ShowsIntroStep shows={step.shows} flow={flow} isDesktop={isDesktop} />;
  }
  return <ShowStep key={step.item.itemId} item={step.item} flow={flow} isDesktop={isDesktop} />;
}

export function ImportReviewPage() {
  const { dict } = useTranslation();
  const header = useShellHeader('import');
  const router = useRouter();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [view, setView] = useState<View>('flow');
  const review = useImportReview();
  const flow = useReviewFlow(review.data);
  const label = useStepLabel(flow.step);
  const back = () => (view === 'all' ? setView('flow') : router.push(IMPORT_ROUTE));

  return (
    <SettingsShell
      {...header}
      stepBack={{
        label: dict.settings.import.back,
        ariaLabel: dict.settings.import.back,
        onPress: back,
      }}
      skeleton={<ReviewSkeleton />}
    >
      <SectionHeader title={header.desktopTitle} subtitle={view === 'flow' ? label : undefined} />
      <div className="flex flex-col gap-5 md:gap-4">
        {review.isError ? (
          <Alert status="danger" className="rounded-2xl">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description>{dict.settings.import.review.loadFailed}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}
        {review.isLoading ? <ReviewSkeleton /> : null}
        {review.data && view === 'all' ? (
          <ReviewOverview review={review.data} onOneByOne={() => setView('flow')} />
        ) : null}
        {review.data && view === 'flow' ? (
          <>
            {flow.step ? (
              <ReviewProgress
                label={label}
                reviewed={flow.reviewed}
                total={flow.total}
                onShowAll={() => setView('all')}
              />
            ) : null}
            <CurrentStep flow={flow} isDesktop={isDesktop} />
          </>
        ) : null}
      </div>
    </SettingsShell>
  );
}
