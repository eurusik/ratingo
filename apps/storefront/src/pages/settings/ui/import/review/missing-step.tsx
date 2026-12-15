'use client';

import { useId, useState } from 'react';
import { InputGroup, Radio, RadioGroup, Skeleton, TextField, toast } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { Search, X } from 'lucide-react';
import { MediaPoster, mediaIdentity } from '@/entities/media';
import type { ImportReviewMissingTitle, ImportTitleCandidate } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { scoreFromPercent } from '@/shared/lib';
import { formatOwnRating } from '@/pages/settings/lib/import/rating-label';
import {
  useDismissReviewItem,
  useMatchReviewItem,
  useReviewCandidates,
} from '@/pages/settings/model/import/review/review-queries';
import type { ReviewFlow } from '@/pages/settings/model/import/review/use-review-flow';
import { CHOICE_TILE } from '../choice-tile';
import { WizardActions } from '../wizard-actions';
import { StepText } from './step-text';

const NONE = 'none';
const TILE = cn(CHOICE_TILE, 'px-3.5 py-2.5');
const CANDIDATE_ROWS = 3;
const TILE_SLOT = 'mt-0 min-w-0';

const candidateKey = (candidate: ImportTitleCandidate) => `${candidate.type}:${candidate.tmdbId}`;

function useFileDetails(item: ImportReviewMissingTitle): string {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.review.missing;
  const score = scoreFromPercent(item.rating);
  const parts = [
    item.title ?? item.searchTitle,
    item.year,
    score === undefined
      ? undefined
      : interpolate(copy.rated, { score: formatOwnRating(locale, score) }),
  ];
  return interpolate(copy.file, { details: parts.filter(Boolean).join(', ') });
}

function CandidateTile({ candidate }: { candidate: ImportTitleCandidate }) {
  const { dict } = useTranslation();
  const identity = [
    mediaIdentity({ type: candidate.type, year: candidate.year ?? undefined }, dict),
    candidate.originalTitle,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Radio
      value={candidateKey(candidate)}
      aria-label={`${candidate.title}, ${identity}`}
      className={TILE_SLOT}
    >
      <Radio.Content className={TILE}>
        <MediaPoster type={candidate.type} posterUrl={candidate.poster?.thumb} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-bold">{candidate.title}</span>
          <span className="truncate text-[13px] text-muted">{identity}</span>
        </span>
      </Radio.Content>
    </Radio>
  );
}

function NoneTile() {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review.missing;
  return (
    <Radio value={NONE} aria-label={`${copy.none}, ${copy.noneHint}`} className={TILE_SLOT}>
      <Radio.Content className={TILE}>
        <span
          aria-hidden
          className="flex h-[60px] w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-muted"
        >
          <X className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-bold">{copy.none}</span>
          <span className="truncate text-[13px] text-muted">{copy.noneHint}</span>
        </span>
      </Radio.Content>
    </Radio>
  );
}

function CandidatesSkeleton() {
  const { dict } = useTranslation();
  return (
    <div role="status" aria-busy className="flex flex-col gap-2.5 md:grid md:grid-cols-2">
      <span className="sr-only">{dict.common.loading}</span>
      {Array.from({ length: CANDIDATE_ROWS }, (_, index) => (
        <div key={index} className={cn(TILE, 'cursor-default')}>
          <Skeleton className="h-[60px] w-10 shrink-0 rounded-lg" />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/5 rounded-full" />
            <Skeleton className="h-3 w-2/5 rounded-full" />
          </span>
        </div>
      ))}
    </div>
  );
}

interface MissingStepProps {
  item: ImportReviewMissingTitle;
  flow: ReviewFlow;
  isDesktop: boolean;
}

export function MissingStep({ item, flow, isDesktop }: MissingStepProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review.missing;
  const listLabelId = useId();
  const fileTitle = item.searchTitle ?? item.title ?? '';
  const [query, setQuery] = useState(fileTitle);
  const [picked, setPicked] = useState<string | null>(null);
  const candidates = useReviewCandidates(item.itemId, query === fileTitle ? '' : query);
  const match = useMatchReviewItem();
  const dismiss = useDismissReviewItem();
  const details = useFileDetails(item);
  const found = candidates.data ?? [];
  const chosen = found.find((candidate) => candidateKey(candidate) === picked);
  const selected = picked === NONE || chosen ? picked : null;
  const isPending = match.isPending || dismiss.isPending;

  const confirm = () => {
    if (isPending) return;
    const request =
      selected === NONE
        ? dismiss.mutateAsync(item.itemId)
        : chosen && match.mutateAsync({ itemId: item.itemId, candidate: chosen });
    if (!request) return;
    request.then(
      () => flow.resolve([item.itemId]),
      () => toast.danger(copy.failed),
    );
  };

  return (
    <>
      <StepText title={copy.title} text={details} isDesktop={isDesktop} />
      <TextField aria-label={copy.search} value={query} onChange={setQuery} fullWidth>
        <InputGroup variant="secondary" fullWidth>
          <InputGroup.Prefix>
            <Search aria-hidden className="size-4.5 text-muted" />
          </InputGroup.Prefix>
          <InputGroup.Input type="search" className="text-base" />
        </InputGroup>
      </TextField>
      <span id={listLabelId} className="sr-only">
        {copy.candidates}
      </span>
      {candidates.isError ? (
        <p role="status" className="text-sm text-danger">
          {copy.searchFailed}
        </p>
      ) : null}
      {!candidates.isLoading && !candidates.isError && found.length === 0 ? (
        <p role="status" className="text-sm text-muted">
          {copy.empty}
        </p>
      ) : null}
      {candidates.isLoading ? (
        <CandidatesSkeleton />
      ) : (
        <RadioGroup
          aria-labelledby={listLabelId}
          value={selected}
          onChange={setPicked}
          className="flex flex-col gap-2.5 md:grid md:grid-cols-2"
        >
          {found.map((candidate) => (
            <CandidateTile key={candidateKey(candidate)} candidate={candidate} />
          ))}
          <NoneTile />
        </RadioGroup>
      )}
      <WizardActions
        primary={{
          label: selected === NONE ? copy.dismiss : copy.confirm,
          onPress: confirm,
          isDisabled: selected === null,
          isPending,
        }}
        secondary={{
          label: copy.later,
          onPress: () => flow.postpone(item.itemId),
          isDisabled: isPending,
        }}
        isPinned={false}
      />
    </>
  );
}
