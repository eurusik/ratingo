'use client';

import { Fragment, useEffect } from 'react';
import { Button, Meter, Skeleton } from '@heroui/react';
import { CalendarClock, Check, ChevronRight, Flag } from 'lucide-react';
import {
  EpisodeStill,
  currentSeason,
  episodeCode,
  episodeMeta,
  episodeTitle,
  formatAirDate,
  nextUpcoming,
  signedInTrackingState,
  seasonName,
  seasonProgress,
  typicalRuntime,
  type Episode,
  type Season,
} from '@/entities/episode';
import { ReminderToggle } from '@/features/media-reminder';
import { WantToWatchButton } from '@/features/save-to-library';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { preloadWhenIdle } from '@/shared/lib';
import { Reveal, TrackingCard } from '@/shared/ui';
import {
  EpisodesSheet,
  NoticeBar,
  useEpisodesTracker,
  type EpisodesTracker,
} from '@/widgets/episodes-sheet';
import { useEpisodesDialog } from '../model/use-episodes-dialog';
import { useRememberTracking } from '../model/use-remember-tracking';
import { useRateMedia } from '../model/use-rate-media';
import { useTitleStatus } from '../model/use-title-status';
import type { ActionMedia } from '../model/action-media';
import { RatingTrigger, type TriggerLook } from './rating-trigger';
import { DesktopMoreMenu } from './more-menu';
import { FreshNumber, FreshText } from './refresh/fresh-text';
import { RatingDialog } from './rating-dialog';
import { RewatchToggle } from './rewatch-toggle';
import { ShowActionsSkeleton } from './show-actions-skeleton';
import { NewEpisodeSlot, StartOverSlot, ViewingMark, useWantsToRewatch } from './show-rewatch';

const EPISODE_SLOT = 'flex min-h-[4.125rem] items-center gap-3';

const PAGE_NOTICE =
  'fixed inset-x-3 bottom-[calc(var(--tab-bar-height)+var(--safe-bottom)+0.75rem)] z-30 md:inset-x-auto md:end-6 md:bottom-6 md:w-[26rem]';

function RateAction({ media, look }: { media: ActionMedia; look: TriggerLook }) {
  const rating = useRateMedia(media);

  if (rating.isResolving) {
    const size = look === 'compactScore' ? 'h-12 w-28' : 'h-13 w-full md:w-32';
    return <Skeleton className={`shrink-0 rounded-full ${size}`} />;
  }
  return (
    <RatingDialog
      mediaItemId={media.mediaItemId}
      type={media.type}
      title={media.title}
      rating={rating}
      trigger={<RatingTrigger rating={rating} look={look} />}
    />
  );
}

interface ShowFact {
  key: string;
  value: number;
  text: string;
}

function useShowFacts(media: ActionMedia, seasons: readonly Season[] | undefined): ShowFact[] {
  const { dict, locale } = useTranslation();
  const runtime = seasons ? typicalRuntime(seasons) : undefined;
  const { seasonCount, episodeCount } = media;
  const facts: (ShowFact | undefined)[] = [
    seasonCount
      ? {
          key: 'seasons',
          value: seasonCount,
          text: formatCount(seasonCount, dict.details.seasons, locale),
        }
      : undefined,
    episodeCount
      ? {
          key: 'episodes',
          value: episodeCount,
          text: formatCount(episodeCount, dict.details.episodes, locale),
        }
      : undefined,
    runtime
      ? {
          key: 'runtime',
          value: runtime,
          text: interpolate(dict.episodes.perEpisode, { minutes: runtime }),
        }
      : undefined,
  ];
  return facts.filter((fact) => fact !== undefined);
}

function ShowFacts({ facts }: { facts: ShowFact[] }) {
  if (facts.length === 0) return null;
  return (
    <p className="mt-1 text-sm text-muted tabular-nums">
      {facts.map(({ key, value, text }, index) => (
        <Fragment key={key}>
          {index > 0 ? ' · ' : null}
          <FreshNumber value={value} text={text} />
        </Fragment>
      ))}
    </p>
  );
}

function StartCard({ media, onWatchedUntil }: { media: ActionMedia; onWatchedUntil?: () => void }) {
  const { dict } = useTranslation();
  const facts = useShowFacts(media, media.seasons);
  const isWatched = useTitleStatus(media) === 'watched';

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div>
            <h2 id={headingId} className="text-[17px] font-extrabold">
              {isWatched ? dict.details.start.watchedTitle : dict.details.start.title}
            </h2>
            <ShowFacts facts={facts} />
          </div>
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
            {isWatched ? (
              <RewatchToggle media={media} className="w-full md:w-auto md:flex-1" />
            ) : (
              <WantToWatchButton media={media} className="w-full md:w-auto md:flex-1" />
            )}
            <div className="flex gap-2.5">
              {onWatchedUntil ? (
                <Button
                  variant="secondary"
                  onPress={onWatchedUntil}
                  className="h-12 min-w-0 flex-1 gap-2 rounded-full px-4 text-[15px] font-semibold text-foreground md:flex-none"
                >
                  <Flag aria-hidden className="size-4.5 shrink-0" />
                  <span className="truncate">{dict.episodes.watchedUntil}</span>
                </Button>
              ) : null}
              <RateAction media={media} look="compactScore" />
            </div>
            <DesktopMoreMenu media={media} />
          </div>
        </>
      )}
    </TrackingCard>
  );
}

function NextEpisode({
  episode,
  tracker,
  onOpen,
}: {
  episode: Episode;
  tracker: EpisodesTracker;
  onOpen: () => void;
}) {
  const { dict, locale } = useTranslation();
  const title = episodeTitle(episode, dict);

  return (
    <div className={EPISODE_SLOT}>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-start transition-opacity outline-none hover:opacity-85 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus active:opacity-70"
      >
        <EpisodeStill episode={episode} badge={episodeCode(episode, dict)} size="card" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[13px] text-muted">{dict.episodes.next}</span>
          <span className="truncate text-[15px] font-bold">{title}</span>
          <span className="truncate text-[13px] text-muted tabular-nums">
            {episodeMeta(episode, true, dict, locale)}
          </span>
        </span>
      </button>
      <Button
        isIconOnly
        variant="primary"
        aria-label={interpolate(dict.episodes.markNext, { title })}
        onPress={() => tracker.toggle(episode, true)}
        className="size-13 shrink-0 rounded-full"
      >
        <Check aria-hidden className="size-6" strokeWidth={2.8} />
      </Button>
    </div>
  );
}

function CaughtUp({ upcoming }: { upcoming?: Episode }) {
  const { dict } = useTranslation();

  return (
    <div className={EPISODE_SLOT}>
      <span
        aria-hidden
        className="flex size-13 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"
      >
        <Check className="size-6" strokeWidth={2.8} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{dict.episodes.caughtUp}</span>
        {upcoming ? (
          <span className="text-[13px] text-muted">
            {interpolate(dict.episodes.remindNext, { code: episodeCode(upcoming, dict) })}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function WatchingCard({
  media,
  seasons,
  tracker,
  onOpen,
}: {
  media: ActionMedia;
  seasons: Season[];
  tracker: EpisodesTracker;
  onOpen: () => void;
}) {
  const { dict, locale } = useTranslation();
  const season = currentSeason(tracker.passSeasons, tracker.summary, tracker.watched, tracker.now);
  const { watched, aired } = seasonProgress(season, tracker.watched, tracker.now);
  const upcoming = nextUpcoming(seasons, tracker.now);
  const upcomingDate = upcoming?.airDate ? formatAirDate(locale, upcoming.airDate) : undefined;

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div>
            <ViewingMark media={media} rewatch={tracker.rewatch} />
            <div className="flex items-center gap-2.5">
              <h2 id={headingId} className="min-w-0 flex-1 truncate text-[17px] font-extrabold">
                {seasonName(season, dict)}
              </h2>
              <span className="text-sm font-semibold text-muted tabular-nums">
                <FreshText text={`${watched}/${aired}`} />
              </span>
              <Button
                variant="ghost"
                aria-haspopup="dialog"
                onPress={onOpen}
                className="-me-2 min-h-tap gap-0.5 px-2 text-[15px] font-semibold text-accent"
              >
                {dict.episodes.allEpisodes}
                <ChevronRight aria-hidden className="size-4.5" />
              </Button>
            </div>
          </div>
          <Meter
            aria-label={interpolate(dict.episodes.seasonProgressLabel, { number: season.number })}
            value={watched}
            maxValue={Math.max(aired, 1)}
            size="sm"
          >
            <Meter.Track>
              <Meter.Fill />
            </Meter.Track>
          </Meter>
          <div>
            {tracker.summary.next ? (
              <NextEpisode episode={tracker.summary.next} tracker={tracker} onOpen={onOpen} />
            ) : (
              <CaughtUp upcoming={upcoming} />
            )}
            <NewEpisodeSlot episode={tracker.newEpisode} onMark={tracker.markOnly} />
          </div>
          {upcoming && upcomingDate ? (
            <div className="flex items-center gap-2 border-t border-separator pt-1.5 text-[13px] text-muted">
              <CalendarClock aria-hidden className="size-4 shrink-0" />
              <p className="min-w-0 flex-1">
                {interpolate(dict.episodes.airs, {
                  code: episodeCode(upcoming, dict),
                  date: upcomingDate,
                })}
              </p>
              <ReminderToggle
                media={{ mediaItemId: media.mediaItemId, title: media.title }}
                look="text"
                className="-me-2"
              />
            </div>
          ) : null}
        </>
      )}
    </TrackingCard>
  );
}

interface TrackedShow {
  media: ActionMedia;
  showId: string;
  seasons: Season[];
}

function EpisodeTracking({ media, showId, seasons }: TrackedShow) {
  const show = {
    showId,
    mediaItemId: media.mediaItemId,
    slug: media.slug,
    seasons,
    title: media.title,
  };
  const tracker = useEpisodesTracker(show);
  const wantsToRewatch = useWantsToRewatch(media);
  const isStatusKnown = useTitleStatus(media) !== undefined;
  useRememberTracking(media, seasons, tracker);
  const { dialog, open, setOpen, setPicking } = useEpisodesDialog({
    seasons,
    canTrack: tracker.canTrack,
    isResolving: tracker.isResolving,
  });

  useEffect(() => preloadWhenIdle(EpisodesSheet.preload), []);

  if (tracker.isResolving || !isStatusKnown) {
    return (
      <ShowActionsSkeleton
        state={signedInTrackingState(media.trackingState)}
        hasMark={wantsToRewatch}
      />
    );
  }
  if (!tracker.canTrack) return <StartCard media={media} />;

  return (
    <>
      {tracker.summary.watched > 0 || tracker.rewatch ? (
        <Reveal key="watching" className="flex flex-col gap-2.5">
          <div>
            <WatchingCard
              media={media}
              seasons={seasons}
              tracker={tracker}
              onOpen={() => open(false)}
            />
            <StartOverSlot media={media} />
          </div>
          <div className="flex items-center gap-2.5 *:flex-1 md:*:flex-none">
            <RateAction media={media} look="myScore" />
            <DesktopMoreMenu media={media} />
          </div>
        </Reveal>
      ) : (
        <Reveal key="start">
          <StartCard media={media} onWatchedUntil={() => open(true)} />
          <StartOverSlot media={media} />
        </Reveal>
      )}
      {dialog.hasOpened ? (
        <EpisodesSheet
          show={show}
          tracker={tracker}
          isOpen={dialog.isOpen}
          isPicking={dialog.isPicking}
          initialSeason={dialog.initialSeason}
          onOpenChange={setOpen}
          onPickingChange={setPicking}
        />
      ) : null}
      <NoticeBar tracker={tracker} className={dialog.isOpen ? 'hidden' : PAGE_NOTICE} />
    </>
  );
}

function UntrackedShow({ media }: { media: ActionMedia }) {
  const isStatusKnown = useTitleStatus(media) !== undefined;
  return isStatusKnown ? <StartCard media={media} /> : <ShowActionsSkeleton state="start" />;
}

export function ShowTracking({ media }: { media: ActionMedia }) {
  if (!media.showId || !media.seasons?.length) return <UntrackedShow media={media} />;
  return (
    <EpisodeTracking
      key={media.showId}
      media={media}
      showId={media.showId}
      seasons={media.seasons}
    />
  );
}
