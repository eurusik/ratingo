'use client';

import { useId, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { Check } from 'lucide-react';
import { mediaIdentity } from '@/entities/media';
import { interpolate, interpolateNodes, useTranslation } from '@/shared/i18n';
import { CARD_LIST, MEDIA_ROW_POSTER, MediaRow, RowStatus } from '@/shared/ui';
import type { MediaImportResult } from '@/shared/api';
import { showEpisodesQuery } from '@/entities/episode';
import {
  useImportedShowWatching,
  type WatchMark,
} from '@/pages/settings/model/import/imported-show-watching';
import { useRatedImportedShows, type RatedShow } from '@/pages/settings/model/import/rated-shows';
import { formatOwnRating } from '@/pages/settings/lib/import/rating-label';
import { preloadEpisodesSheet } from '@/widgets/episodes-sheet';
import { WatchSheet } from './watch-sheet';

const COLLAPSED_SHOWS = 3;

function useShowMeta() {
  const { dict, locale } = useTranslation();
  const copy = dict.settings.import.shows;
  return (show: RatedShow, mark: WatchMark | undefined): ReactNode => {
    if (mark?.kind === 'stoppedAt') {
      return interpolateNodes(copy.stoppedAt, {
        code: <span className="whitespace-nowrap">{mark.code}</span>,
      });
    }
    if (mark?.kind === 'caughtUp') return copy.caughtUp;
    if (mark) return copy.notStarted;
    if (show.score === undefined) return undefined;
    return interpolate(copy.rated, { score: formatOwnRating(locale, show.score) });
  };
}

interface ShowRowProps {
  show: RatedShow;
  mark?: WatchMark;
  isBusy: boolean;
  onToggle: () => void;
}

function useSheetPreload(slug: string) {
  const queryClient = useQueryClient();
  return () => {
    preloadEpisodesSheet();
    void queryClient.prefetchQuery(showEpisodesQuery(slug));
  };
}

function ShowRow({ show, mark, isBusy, onToggle }: ShowRowProps) {
  const { dict } = useTranslation();
  const preload = useSheetPreload(show.slug);
  const copy = dict.settings.import.shows;
  const meta = useShowMeta()(show, mark);
  const isWatching = mark !== undefined;

  return (
    <li>
      <MediaRow
        title={show.title}
        identity={mediaIdentity({ type: 'show', year: show.year }, dict)}
        imageUrl={show.imageUrl}
        status={meta ? <RowStatus>{meta}</RowStatus> : null}
        action={
          <Button
            variant={isWatching ? 'secondary' : 'outline'}
            aria-pressed={isWatching}
            aria-label={interpolate(copy.watchingLabel, { title: show.title })}
            isPending={isBusy}
            onPress={onToggle}
            onHoverStart={mark ? undefined : preload}
            onFocus={mark ? undefined : preload}
            className={cn(
              'h-11 shrink-0 gap-1 rounded-full px-3 text-sm font-semibold',
              isWatching && 'text-accent',
            )}
          >
            {isWatching ? <Check aria-hidden className="size-4" /> : null}
            {copy.watching}
          </Button>
        }
      />
    </li>
  );
}

const SHOW_LIST = cn(
  CARD_LIST,
  'md:grid md:grid-cols-2 md:gap-x-6 md:[&>li:nth-child(2)]:border-t-0',
);

function RatedShowsSkeleton() {
  const { dict } = useTranslation();
  const rows = Array.from({ length: COLLAPSED_SHOWS }, (_, index) => index);

  return (
    <div role="status" aria-busy className="flex flex-col gap-2 md:gap-2.5">
      <span className="sr-only">{dict.common.loading}</span>
      <Skeleton className="mx-1 h-4 w-64 rounded-md md:mx-0 md:h-5" />
      <ul className={SHOW_LIST}>
        {rows.map((row) => (
          <li key={row} className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
            <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
            <span className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4.5 w-28 rounded-md" />
              <Skeleton className="h-3.5 w-20 rounded-md" />
              <Skeleton className="h-3.5 w-24 rounded-md" />
            </span>
            <Skeleton className="h-11 w-26 shrink-0 rounded-full" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RatedShows({
  result,
  isDesktop,
}: {
  result: MediaImportResult;
  isDesktop: boolean;
}) {
  const { dict } = useTranslation();
  const copy = dict.settings.import.shows;
  const titleId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const ratedShows = useRatedImportedShows(result);
  const shows = ratedShows.data ?? [];
  const watching = useImportedShowWatching();

  if (ratedShows.isLoading) return <RatedShowsSkeleton />;
  if (shows.length === 0) return null;
  const visible = isExpanded ? shows : shows.slice(0, COLLAPSED_SHOWS);
  const canExpand = !isExpanded && shows.length > COLLAPSED_SHOWS;
  const expand = (
    <Button
      variant="ghost"
      onPress={() => setIsExpanded(true)}
      className={cn(
        'min-h-tap rounded-full font-semibold text-accent',
        isDesktop ? 'ms-auto' : 'self-center',
      )}
    >
      {interpolate(copy.showAll, { count: shows.length })}
    </Button>
  );

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2 md:gap-2.5">
      {isDesktop ? (
        <div className="flex items-baseline gap-2.5">
          <h2 id={titleId} className="text-[17px] font-extrabold">
            {copy.deskTitle}
          </h2>
          <span className="min-w-0 flex-1 text-sm text-muted">{copy.deskHint}</span>
          {canExpand ? expand : null}
        </div>
      ) : (
        <h2 id={titleId} className="mx-1 text-[13px] font-bold text-muted">
          {copy.title}
        </h2>
      )}
      <ul className={SHOW_LIST}>
        {visible.map((show) => {
          const mark = watching.marks[show.mediaItemId];
          return (
            <ShowRow
              key={show.mediaItemId}
              show={show}
              mark={mark}
              isBusy={watching.isBusy(show.mediaItemId)}
              onToggle={() => (mark ? void watching.unmark(show) : watching.open(show))}
            />
          );
        })}
      </ul>
      {canExpand && !isDesktop ? expand : null}
      {watching.openShow ? (
        <WatchSheet
          key={watching.openShow.mediaItemId}
          show={watching.openShow}
          onMark={(show, mark) => void watching.markWatching(show, mark)}
          onClose={watching.close}
        />
      ) : null}
    </section>
  );
}
