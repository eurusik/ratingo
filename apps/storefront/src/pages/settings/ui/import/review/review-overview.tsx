'use client';

import { useId } from 'react';
import { mediaIdentity } from '@/entities/media';
import type { ImportReview, ImportReviewMissingTitle } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { scoreFromPercent } from '@/shared/lib';
import { CARD_LIST, MediaRow, RowStatus, SECTION_COUNT } from '@/shared/ui';
import { formatOwnRating } from '@/pages/settings/lib/import/rating-label';
import { WizardActions } from '../wizard-actions';

interface OverviewRow {
  key: string;
  title: string;
  identity: string;
  imageUrl?: string;
  score?: number;
}

function OverviewSection({ title, rows }: { title: string; rows: readonly OverviewRow[] }) {
  const { dict, locale } = useTranslation();
  const headingId = useId();
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        id={headingId}
        className="flex min-h-tap items-center text-xl font-extrabold tracking-tight"
      >
        {title}
        <span className={SECTION_COUNT}>{rows.length}</span>
      </h2>
      <ul className={CARD_LIST}>
        {rows.map((row) => (
          <li key={row.key}>
            <MediaRow
              title={row.title}
              identity={row.identity}
              imageUrl={row.imageUrl}
              status={
                row.score === undefined ? null : (
                  <RowStatus>
                    {interpolate(dict.settings.import.shows.rated, {
                      score: formatOwnRating(locale, row.score),
                    })}
                  </RowStatus>
                )
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function missingIdentity(item: ImportReviewMissingTitle, dict: Dictionary): string {
  const kind = item.type
    ? mediaIdentity({ type: item.type, year: item.year ?? undefined }, dict)
    : item.year;
  const original = item.searchTitle !== item.title ? item.searchTitle : undefined;
  return [kind, original].filter(Boolean).join(', ');
}

interface ReviewOverviewProps {
  review: ImportReview;
  onOneByOne: () => void;
}

export function ReviewOverview({ review, onOneByOne }: ReviewOverviewProps) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.review.overview;
  const missing = review.missingTitles.map((item) => ({
    key: item.itemId,
    title: item.title ?? item.searchTitle ?? dict.settings.import.result.untitled,
    identity: missingIdentity(item, dict),
    score: scoreFromPercent(item.rating),
  }));
  const shows = review.showsWithoutProgress.map((show) => ({
    key: show.itemId,
    title: show.title,
    identity: mediaIdentity({ type: 'show', year: show.year ?? undefined }, dict),
    imageUrl: show.poster?.medium,
    score: scoreFromPercent(show.rating),
  }));

  if (missing.length + shows.length === 0) {
    return <p className="text-[15px] text-muted">{copy.empty}</p>;
  }

  return (
    <>
      <OverviewSection title={copy.missing} rows={missing} />
      <OverviewSection title={copy.shows} rows={shows} />
      <WizardActions primary={{ label: copy.oneByOne, onPress: onOneByOne }} isPinned={false} />
    </>
  );
}
