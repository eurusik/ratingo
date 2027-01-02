'use client';

import { useMemo } from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { unpackSeasons, type PackedSeason } from '@/entities/episode';
import { isSaved, useIsSaveStatusLoading, useSaveStatus } from '@/entities/library';
import { useSeasonsWithPublishedTitles } from '@/features/fix-text';
import { ReminderToggle, type ReminderTrigger } from '@/features/media-reminder';
import { SaveToWatchCta, WantToWatchButton } from '@/features/save-to-library';
import { useTranslation } from '@/shared/i18n';
import { AppearingReveal, GrowingSlot, Reveal, TrackingCard } from '@/shared/ui';
import { useRateMedia } from '../model/use-rate-media';
import { useTitleStatus } from '../model/use-title-status';
import type { ActionMedia, PageMedia } from '../model/action-media';
import { MoreMenuSkeleton, MovieActionsSkeleton } from './actions-skeleton';
import { RatingTrigger } from './rating-trigger';
import { DesktopMoreMenu } from './more-menu';
import { RewatchToggle } from './rewatch-toggle';
import { RatingDialog } from './rating-dialog';
import { ShowActionsSkeleton } from './show-actions-skeleton';
import { ShowTracking } from './show-tracking';
import { WatchAgainButton } from './watch-again-button';

export type { ActionMedia, PageMedia } from '../model/action-media';

function upcomingReminderOf(media: ActionMedia): ReminderTrigger | undefined {
  if (media.type === 'show') return 'premiere';
  return media.upcoming === 'dated' ? 'release' : undefined;
}

function UpcomingActions({ media }: { media: ActionMedia }) {
  const reminder = upcomingReminderOf(media);
  return (
    <div className="flex items-center gap-2.5">
      <WantToWatchButton media={media} className="flex-1 md:flex-none" />
      {reminder ? (
        <ReminderToggle
          media={{ mediaItemId: media.mediaItemId, title: media.title }}
          trigger={reminder}
          look="button"
        />
      ) : null}
      <DesktopMoreMenu media={media} />
    </div>
  );
}

function MovieActions({ media }: { media: ActionMedia }) {
  const rating = useRateMedia(media);
  const status = useTitleStatus(media);
  const isInPlan = isSaved(useSaveStatus(media.mediaItemId));
  const isSaveStatusLoading = useIsSaveStatusLoading(media.mediaItemId);
  const isResolving = rating.isResolving || isSaveStatusLoading;
  const isWatched = rating.rating !== null || status === 'watched';
  const isPlannedAgain = isWatched && isInPlan && !isResolving;

  const rate = isResolving ? (
    <MovieActionsSkeleton key="rate" isWatched={isWatched} className="basis-full md:basis-auto" />
  ) : (
    <RatingDialog
      key="rate"
      mediaItemId={media.mediaItemId}
      type={media.type}
      title={media.title}
      rating={rating}
      trigger={
        <RatingTrigger
          rating={rating}
          look={isPlannedAgain ? 'compactScore' : 'watched'}
          isWatched={isWatched}
        />
      }
    />
  );
  const rewatch = (
    <GrowingSlot
      key="rewatch"
      isOpen={isWatched}
      className={cn(
        'md:flex-none md:basis-auto',
        isPlannedAgain ? 'min-w-0 flex-1' : 'basis-full',
        !isWatched && 'md:hidden',
      )}
    >
      <RewatchToggle
        media={media}
        isCompact={isPlannedAgain}
        className="mt-2.5 w-full md:mt-0 md:w-auto"
      />
    </GrowingSlot>
  );

  return (
    <Reveal
      isEnabled={!isResolving}
      className={cn(
        'flex flex-wrap items-end gap-x-2.5 md:items-center md:pb-0',
        isPlannedAgain && 'pb-1',
      )}
    >
      {isPlannedAgain ? (
        <AppearingReveal className="basis-full md:basis-auto">
          <WatchAgainButton media={media} />
        </AppearingReveal>
      ) : null}
      {isWatched || isResolving ? null : (
        <WantToWatchButton media={media} className="flex-1 md:flex-none" />
      )}
      {isPlannedAgain ? [rewatch, rate] : [rate, rewatch]}
      {isResolving ? <MoreMenuSkeleton /> : <DesktopMoreMenu media={media} />}
    </Reveal>
  );
}

function GuestTracking({ media }: { media: ActionMedia }) {
  const { dict } = useTranslation();

  return (
    <TrackingCard>
      {(headingId) => (
        <>
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"
            >
              <Bell className="size-5.5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={headingId} className="text-[17px] font-extrabold">
                {dict.details.guest.title}
              </h2>
              <p className="mt-1 text-sm leading-snug text-muted">{dict.details.guest.text}</p>
            </div>
          </div>
          <SaveToWatchCta media={media} label={dict.details.guest.action} className="w-full" />
          <p className="text-center text-xs text-muted">{dict.details.guest.hint}</p>
        </>
      )}
    </TrackingCard>
  );
}

function ShowActions({ media }: { media: ActionMedia }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <ShowActionsSkeleton state={media.trackingState ?? 'guest'} />;
  if (!isAuthenticated) return <GuestTracking media={media} />;
  return <ShowTracking media={media} />;
}

function MediaActions({ media }: { media: ActionMedia }) {
  if (media.upcoming) return <UpcomingActions media={media} />;
  if (media.type === 'show') return <ShowActions media={media} />;
  return <MovieActions media={media} />;
}

interface HeroActionsProps {
  media: PageMedia;
  packedSeasons?: PackedSeason[];
}

export function HeroActions({ media, packedSeasons }: HeroActionsProps) {
  const pageSeasons = useMemo(() => packedSeasons && unpackSeasons(packedSeasons), [packedSeasons]);
  const seasons = useSeasonsWithPublishedTitles(media.mediaItemId, pageSeasons);
  return <MediaActions media={{ ...media, seasons }} />;
}
