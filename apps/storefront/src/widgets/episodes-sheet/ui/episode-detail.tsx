'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, ToggleButton } from '@heroui/react';
import { Check, ChevronLeft, ChevronRight, Pencil, X } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import {
  EpisodeStill,
  NextBadge,
  TvMazeRating,
  episodeCode,
  episodeFullMeta,
  episodeKey,
  episodeOriginalTitle,
  episodeShortCode,
  episodeTitle,
  hasAired,
  isOverviewSpoiler,
  type Episode,
} from '@/entities/episode';
import type { PublishedFix } from '@/entities/fix';
import { FixEpisodeDialog, PublishedNotice, useFixSession } from '@/features/fix-text';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { originalTitleLang } from '@/shared/lib';
import { ForeignText } from '@/shared/ui';
import { episodeNeighbours } from '../model/episode-neighbours';
import type { EpisodesShow, EpisodesTracker } from '../model/use-episodes-tracker';
import { useShownOverview } from '../model/use-shown-overview';
import { EpisodeOverviewBlock } from './episode-overview-block';
import { NoticeBar } from './notice-bar';

type DetailLayout = 'page' | 'pane';

interface EpisodeDetailProps {
  layout?: DetailLayout;
  show: Pick<EpisodesShow, 'mediaItemId' | 'seasons'> & { slug: string };
  episode: Episode;
  tracker: EpisodesTracker;
  onOpen: (episode: Episode) => void;
  onBack: () => void;
  onClose: () => void;
}

function spoilerHintFor(
  episode: Episode,
  tracker: EpisodesTracker,
  dict: Dictionary,
): string | undefined {
  const nextToWatch = tracker.summary.next;
  if (!nextToWatch || !isOverviewSpoiler(episode, tracker.watched, nextToWatch)) return undefined;
  return interpolate(dict.episodes.detail.spoilerHint, { code: episodeCode(nextToWatch, dict) });
}

function EpisodeFacts({ episode }: { episode: Episode }) {
  const { dict, locale } = useTranslation();

  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted tabular-nums">
      {episodeFullMeta(episode, dict, locale)}
      {episode.rating !== undefined ? <TvMazeRating rating={episode.rating} /> : null}
    </p>
  );
}

function WatchedToggle({
  isWatched,
  onChange,
}: {
  isWatched: boolean;
  onChange: (watched: boolean) => void;
}) {
  const { dict } = useTranslation();

  return (
    <ToggleButton
      isSelected={isWatched}
      onChange={onChange}
      className={cn(
        'h-14 w-full gap-2 rounded-full text-base font-bold',
        isWatched ? 'bg-default text-foreground' : 'bg-accent text-accent-foreground',
      )}
    >
      {isWatched ? (
        <span className="flex size-5.5 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Check aria-hidden className="size-3.5" strokeWidth={3} />
        </span>
      ) : (
        <Check aria-hidden className="size-5" strokeWidth={2.4} />
      )}
      {isWatched ? dict.episodes.detail.watched : dict.episodes.detail.markWatched}
    </ToggleButton>
  );
}

interface NeighbourLinkProps {
  episode: Episode;
  direction: 'previous' | 'next';
  onOpen: (episode: Episode) => void;
}

function NeighbourLink({ episode, direction, onOpen }: NeighbourLinkProps) {
  const { dict } = useTranslation();
  const title = episodeTitle(episode, dict);
  const label = interpolate(dict.episodes.detail[direction], {
    code: episodeCode(episode, dict),
    title,
  });
  const isNext = direction === 'next';

  return (
    <Button
      variant="outline"
      aria-label={label}
      onPress={() => onOpen(episode)}
      className={cn(
        'h-11 w-full min-w-0 gap-1 rounded-full font-semibold',
        isNext ? 'col-start-2 justify-end ps-3.5 pe-2' : 'justify-start ps-2 pe-3.5',
      )}
    >
      {isNext ? null : <ChevronLeft aria-hidden className="size-4.5 shrink-0 text-muted" />}
      <span aria-hidden className="shrink-0 text-muted">
        {episodeShortCode(episode, dict)}
      </span>
      <span aria-hidden className="truncate">
        {title}
      </span>
      {isNext ? <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted" /> : null}
    </Button>
  );
}

interface DetailHeaderProps {
  episode: Episode;
  layout: DetailLayout;
  action: ReactNode;
  onBack: () => void;
  onClose: () => void;
}

function DetailHeader({ episode, layout, action, onBack, onClose }: DetailHeaderProps) {
  const { dict } = useTranslation();

  if (layout === 'pane') {
    return (
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-sm font-semibold text-muted tabular-nums">
          {episodeCode(episode, dict)}
        </span>
        <div className="flex gap-2">
          {action}
          <Button
            isIconOnly
            variant="tertiary"
            aria-label={dict.episodes.detail.close}
            onPress={onBack}
            className="size-11 rounded-full"
          >
            <X aria-hidden className="size-5" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2.5">
      <Button
        variant="tertiary"
        onPress={onBack}
        className="h-11 gap-1 rounded-full ps-2.5 pe-4 font-semibold text-foreground"
      >
        <ChevronLeft aria-hidden className="size-5 text-muted" />
        {interpolate(dict.episodes.season, { number: episode.seasonNumber })}
      </Button>
      <div className="flex gap-2">
        {action}
        <Button
          isIconOnly
          variant="tertiary"
          aria-label={dict.common.close}
          onPress={onClose}
          className="size-11 rounded-full"
        >
          <X aria-hidden className="size-5" />
        </Button>
      </div>
    </div>
  );
}

function FixButton({ onPress }: { onPress: () => void }) {
  const { dict } = useTranslation();

  return (
    <Button
      isIconOnly
      variant="tertiary"
      aria-label={dict.fixText.episodeAction}
      onPress={onPress}
      className="size-11 rounded-full"
    >
      <Pencil aria-hidden className="size-4.5" />
    </Button>
  );
}

export function EpisodeDetail({
  show,
  episode,
  tracker,
  onOpen,
  onBack,
  onClose,
  layout = 'page',
}: EpisodeDetailProps) {
  const { dict, locale } = useTranslation();
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const place = {
    mediaItemId: show.mediaItemId,
    episode: { seasonNumber: episode.seasonNumber, episodeNumber: episode.number },
  };
  const overview = useShownOverview(show.slug, episode, place);
  const fix = useFixSession(FixEpisodeDialog.preload);
  const [published, setPublished] = useState<{
    episodeKey: string;
    fixes: PublishedFix[];
    isFirstEver: boolean;
  }>();
  const { previous, next } = episodeNeighbours(show.seasons, episode);
  const isWatched = episode.id !== undefined && tracker.watched.has(episode.id);
  const canMark = episode.id !== undefined && hasAired(episode, tracker.now);
  const isNextToWatch = episode.id !== undefined && tracker.summary.next?.id === episode.id;
  const originalTitle = episodeOriginalTitle(episode, locale);
  const key = episodeKey(episode);

  useEffect(() => {
    if (layout === 'page') sectionRef.current?.scrollIntoView({ block: 'nearest' });
    headingRef.current?.focus({ preventScroll: true });
  }, [key, layout]);

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="flex flex-col gap-4 pb-[calc(1.5rem+var(--safe-bottom))]"
    >
      <DetailHeader
        episode={episode}
        layout={layout}
        action={fix.canFix ? <FixButton onPress={fix.open} /> : null}
        onBack={onBack}
        onClose={onClose}
      />
      <EpisodeStill episode={episode} badge={episodeCode(episode, dict)} size="hero" isPriority />
      <div className="flex flex-col gap-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            ref={headingRef}
            id={headingId}
            tabIndex={-1}
            className="min-w-0 text-[22px] leading-tight font-extrabold tracking-tight break-words outline-none"
          >
            {episodeTitle(episode, dict)}
          </h2>
          {isNextToWatch ? <NextBadge /> : null}
        </div>
        {originalTitle ? (
          <ForeignText
            as="p"
            lang={originalTitleLang(episode.originalTitleLanguage)}
            className="mb-2 line-clamp-2 text-[15px] leading-snug font-medium text-balance wrap-anywhere text-foreground/72"
          >
            {originalTitle}
          </ForeignText>
        ) : null}
        <EpisodeFacts episode={episode} />
      </div>
      <EpisodeOverviewBlock
        key={key}
        state={overview}
        spoilerHint={spoilerHintFor(episode, tracker, dict)}
      />
      {canMark ? (
        <WatchedToggle
          isWatched={isWatched}
          onChange={(isSelected) => tracker.toggle(episode, isSelected)}
        />
      ) : null}
      {published?.episodeKey === key ? (
        <PublishedNotice
          key={`published-${fix.id}`}
          place={place}
          published={published.fixes}
          isFirstEver={published.isFirstEver}
          onSettled={() => setPublished(undefined)}
        />
      ) : null}
      {layout === 'page' ? <NoticeBar tracker={tracker} className="w-full" /> : null}
      {previous || next ? (
        <nav aria-label={dict.episodes.detail.neighbours} className="grid grid-cols-2 gap-2">
          {previous ? (
            <NeighbourLink episode={previous} direction="previous" onOpen={onOpen} />
          ) : null}
          {next ? <NeighbourLink episode={next} direction="next" onOpen={onOpen} /> : null}
        </nav>
      ) : null}
      {fix.id > 0 ? (
        <FixEpisodeDialog
          key={fix.id}
          mediaItemId={show.mediaItemId}
          episode={episode}
          isOpen={fix.isOpen}
          onClose={fix.close}
          onPublished={(fixes, isFirstEver) =>
            setPublished(fixes.length > 0 ? { episodeKey: key, fixes, isFirstEver } : undefined)
          }
        />
      ) : null}
    </section>
  );
}
