'use client';

import { useEffect, useMemo } from 'react';
import { Check } from 'lucide-react';
import { libraryListRoute } from '@/entities/library';
import type { MediaImportResult } from '@/shared/api';
import { IMPORT_REVIEW_ROUTE } from '@/shared/config';
import { formatCount, formatNumber, interpolate, useTranslation } from '@/shared/i18n';
import { importProgress, type ImportProgress } from '@/pages/settings/model/import/import-batches';
import { useImportBatches } from '@/pages/settings/model/import/import-queries';
import { summarizeImport } from '@/pages/settings/model/import/import-summary';
import { reviewCount, useImportReview } from '@/pages/settings/model/import/review/review-queries';
import type { ImportWizard } from '@/pages/settings/model/import/use-import-wizard';
import { NotFoundList } from './not-found-list';
import { PendingBatch } from './pending-batch';
import { RatedShows } from './rated-shows';
import { ReviewCard } from './review/review-card';
import { STEP_TITLE, StepHeading } from './step-heading';
import { WizardActions } from './wizard-actions';

interface ResultStatsProps {
  progress: ImportProgress;
  episodes: number;
  isDesktop: boolean;
}

function ResultStats({ progress, episodes, isDesktop }: ResultStatsProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.result;
  const stats = [
    { label: copy.added, value: progress.added },
    { label: isDesktop ? copy.existingDesk : copy.existing, value: progress.existing },
    episodes > 0 && progress.notFound === 0
      ? { label: copy.episodesDated, value: episodes }
      : { label: copy.notFound, value: progress.notFound },
  ];

  return (
    <dl className="grid grid-cols-3 gap-2 md:gap-3">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-[18px] bg-surface px-3 py-3.5 md:rounded-[20px] md:p-4.5"
        >
          <dt className="text-xs text-muted md:text-[13px]">{stat.label}</dt>
          <dd className="mt-1 text-[22px] font-extrabold tabular-nums md:mt-1.5 md:text-[28px]">
            {formatNumber(locale, stat.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface ResultStepProps {
  wizard: ImportWizard;
  isDesktop: boolean;
  origin: string;
}

function useImportProgress(result: MediaImportResult, importedAt: number): ImportProgress {
  const batches = useImportBatches();
  const isListedSinceImport = batches.dataUpdatedAt >= importedAt;
  return importProgress(result, isListedSinceImport ? batches.data : undefined);
}

function useResultTitle(progress: ImportProgress): string {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import;
  if (progress.added > 0) {
    return interpolate(copy.result.title, {
      titles: formatCount(progress.added, copy.titles, locale),
    });
  }
  if (progress.searching > 0) {
    return interpolate(copy.result.searching, {
      titles: formatCount(progress.searching, copy.titles, locale),
    });
  }
  return copy.result.nothingNew;
}

export function ResultStep({ wizard, isDesktop, origin }: ResultStepProps) {
  const { result, finishedAt } = wizard.state;
  if (!result) return null;
  return (
    <ImportResult
      wizard={wizard}
      result={result}
      importedAt={finishedAt ?? 0}
      isDesktop={isDesktop}
      origin={origin}
    />
  );
}

interface ImportResultProps extends ResultStepProps {
  result: MediaImportResult;
  importedAt: number;
}

function ImportResult({ wizard, result, importedAt, isDesktop, origin }: ImportResultProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import;
  const progress = useImportProgress(result, importedAt);
  const title = useResultTitle(progress);
  const episodes = useMemo(
    () => summarizeImport(wizard.state.files).episodes,
    [wizard.state.files],
  );
  const review = useImportReview();
  const toReview = progress.outcome === 'running' ? 0 : reviewCount(review.data);
  const { refetch } = review;
  useEffect(() => {
    if (progress.outcome === 'completed') void refetch({ cancelRefetch: false });
  }, [progress.outcome, refetch]);

  return (
    <>
      <div className="flex flex-col items-center gap-2.5 pt-2 text-center md:flex-row md:gap-3.5 md:pt-0 md:text-start">
        <span
          aria-hidden
          className="flex size-16 items-center justify-center rounded-full bg-success/15 text-success md:size-13"
        >
          <Check className="size-7.5 md:size-6.5" strokeWidth={2.6} />
        </span>
        <StepHeading className={isDesktop ? 'text-2xl font-extrabold' : STEP_TITLE}>
          {title}
        </StepHeading>
        {isDesktop ? null : <p className="text-[15px] text-muted">{origin}</p>}
      </div>
      <ResultStats progress={progress} episodes={episodes} isDesktop={isDesktop} />
      {result.pendingBatch ? (
        <PendingBatch pending={result.pendingBatch} progress={progress} />
      ) : null}
      <RatedShows result={result} isDesktop={isDesktop} />
      <NotFoundList items={result.details.notFound} isDesktop={isDesktop} />
      {review.data && toReview > 0 ? <ReviewCard review={review.data} count={toReview} /> : null}
      <WizardActions
        hint={copy.result.footer}
        primary={
          toReview > 0
            ? {
                label: interpolate(copy.review.card.open, { count: toReview }),
                href: IMPORT_REVIEW_ROUTE,
              }
            : { label: copy.result.openHistory, href: libraryListRoute('history') }
        }
        secondary={
          toReview > 0
            ? { label: copy.result.openHistory, href: libraryListRoute('history') }
            : { label: copy.result.again, onPress: wizard.restart }
        }
        isPinned={false}
      />
    </>
  );
}
