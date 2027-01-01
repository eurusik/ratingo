'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { ImportReview } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY, IMPORT_ROUTE } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { changeStep, navigateBack, useMediaQuery, usePendingWhileMoving } from '@/shared/lib';
import { Reveal, SPLIT_SHELL_FULL_BLEED, StepTransition } from '@/shared/ui';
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
import { STEP_HEADING_ID } from '../step-heading';

type View = 'flow' | 'all';

const RECENT_REVIEW_MS = 30_000;

function useStepLabel(step: ReviewStep | undefined, showsLeft: number): string | undefined {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review;
  if (!step) return undefined;
  if (step.kind === 'missing') {
    return interpolate(copy.missingProgress, { position: step.position, total: step.total });
  }
  return interpolate(copy.showsProgress, { count: showsLeft });
}

interface CurrentStepProps {
  flow: ReviewFlow;
  isDesktop: boolean;
  onShowAll: () => void;
}

function stepKey(step: ReviewStep | undefined): string {
  if (!step) return 'done';
  return step.kind === 'showsIntro' ? step.kind : step.item.itemId;
}

function useFocusOnStepChange(key: string) {
  const shownKey = useRef(key);
  useLayoutEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    window.scrollTo({ top: 0 });
    document.getElementById(STEP_HEADING_ID)?.focus({ preventScroll: true });
  }, [key]);
}

function CurrentStep({ flow, isDesktop, onShowAll }: CurrentStepProps) {
  const { dict } = useTranslation();
  const { step } = flow;
  if (flow.total === 0) {
    return <p className="text-[15px] text-muted">{dict.settings.import.review.overview.empty}</p>;
  }
  if (!step) return <ReviewDone flow={flow} isDesktop={isDesktop} onShowAll={onShowAll} />;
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

function useShownReview(): { review: ImportReview | undefined; isError: boolean } {
  const query = useImportReview();
  const [openedAt] = useState(Date.now);
  const isRecent = query.data !== undefined && openedAt - query.dataUpdatedAt < RECENT_REVIEW_MS;
  const review = query.isFetchedAfterMount || isRecent ? query.data : undefined;
  const isPending = usePendingWhileMoving(review === undefined && !query.isError);
  return { review: isPending ? undefined : review, isError: query.isError && !isPending };
}

function useReviewHeader() {
  const { dict } = useTranslation();
  const header = useShellHeader('import');
  const title = dict.settings.import.review.title;
  return { ...header, phoneTitle: title, desktopTitle: title };
}

export function ImportReviewPage() {
  const { dict } = useTranslation();
  const header = useReviewHeader();
  const router = useRouter();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [view, setView] = useState<View>('flow');
  const { review: freshReview, isError } = useShownReview();
  const flow = useReviewFlow(freshReview);
  const label = useStepLabel(flow.step, flow.pendingShowCount);
  const shownKey = freshReview ? `${view}:${stepKey(flow.step)}` : 'loading';
  useFocusOnStepChange(shownKey);
  const back = () => {
    if (view === 'all') changeStep('back', () => setView('flow'));
    else void navigateBack(router, IMPORT_ROUTE, { returnsOnlyToFallback: true });
  };
  const showAll = () => changeStep('forward', () => setView('all'));
  const showsProgress = freshReview !== undefined && view === 'flow' && flow.step !== undefined;
  const progress = showsProgress ? { value: flow.reviewed, max: flow.total, label } : undefined;

  return (
    <SettingsShell
      {...header}
      stepBack={{
        label: dict.settings.import.back,
        ariaLabel: dict.settings.import.back,
        onPress: back,
      }}
      progress={progress}
      revealsOwnContent
      skeleton={<ReviewSkeleton />}
    >
      <SectionHeader
        title={header.desktopTitle}
        subtitle={view === 'flow' ? label : undefined}
        progress={progress}
      />
      <div className="flex flex-1 flex-col gap-5 md:gap-4">
        {isError ? (
          <Alert status="danger" className="rounded-2xl">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description>{dict.settings.import.review.loadFailed}</Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}
        {!freshReview && !isError ? <ReviewSkeleton /> : null}
        {showsProgress ? (
          <ReviewProgress label={label} total={flow.total} onShowAll={showAll} />
        ) : null}
        {freshReview ? (
          <StepTransition
            stepKey={shownKey}
            className={cn('flex flex-1 flex-col', SPLIT_SHELL_FULL_BLEED)}
          >
            <Reveal className="flex flex-1 flex-col gap-5 md:gap-4">
              {view === 'all' ? (
                <ReviewOverview
                  review={freshReview}
                  onOneByOne={() =>
                    changeStep('forward', () => {
                      flow.revisitLater();
                      setView('flow');
                    })
                  }
                />
              ) : (
                <CurrentStep flow={flow} isDesktop={isDesktop} onShowAll={showAll} />
              )}
            </Reveal>
          </StepTransition>
        ) : null}
      </div>
    </SettingsShell>
  );
}

export function ImportReviewSkeleton() {
  const header = useReviewHeader();
  return (
    <SettingsShell {...header} skeleton={<ReviewSkeleton />}>
      <SectionHeader title={header.desktopTitle} />
      <ReviewSkeleton />
    </SettingsShell>
  );
}
