'use client';

import { memo, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { ReminderToggle } from '@/features/media-reminder';
import { SaveButton } from '@/features/save-to-library';
import type { CalendarEpisode } from '@/shared/api';
import { mediaRoute, showSeasonRoute, tmdbPosterUrl } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import {
  MediaRow,
  RowCheckButton,
  RowEvent,
  RowStatus,
  RowTextButton,
  type RowMenu,
} from '@/shared/ui';
import {
  episodeAction,
  episodeMark,
  type EpisodeAction,
  type EpisodeMark,
} from '../model/day-plan';
import { calendarEpisodeCode, episodeReleaseTime } from '../model/episode-line';
import { useEpisodeWatchToggle } from '../model/use-episode-watch-toggle';
import { useCalendarContext } from './calendar-context';

const MARK_TONE = {
  newSeries: 'accent',
  newSeason: 'inverse',
  finale: 'warning',
} as const satisfies Record<EpisodeMark, string>;

function EpisodeStatus({ episode }: { episode: CalendarEpisode }) {
  const { dict, locale } = useTranslation();
  const mark = episodeMark(episode);
  if (mark) return <RowEvent tone={MARK_TONE[mark]}>{dict.calendar[mark]}</RowEvent>;
  const time = episodeReleaseTime(episode, dict, locale);
  return time ? <RowStatus>{time}</RowStatus> : null;
}

function WatchCheck({ episode }: { episode: CalendarEpisode }) {
  const { dict } = useTranslation();
  const toggle = useEpisodeWatchToggle(episode);

  return (
    <RowCheckButton
      label={interpolate(dict.calendar.markWatched, {
        show: episode.showTitle,
        code: calendarEpisodeCode(episode, dict),
      })}
      isChecked={episode.isWatched}
      onCheck={() => toggle(!episode.isWatched)}
    />
  );
}

function StartWatchingButton({ episode }: { episode: CalendarEpisode }) {
  const { dict } = useTranslation();
  const { start, pendingShowId } = useCalendarContext();

  return (
    <RowTextButton
      label={interpolate(dict.calendar.startWatchingLabel, { show: episode.showTitle })}
      isPending={pendingShowId === episode.showId}
      onPress={() => start(episode)}
    >
      {dict.calendar.startWatching}
    </RowTextButton>
  );
}

function EpisodeActionButton({
  episode,
  action,
}: {
  episode: CalendarEpisode;
  action: EpisodeAction;
}): ReactNode {
  switch (action) {
    case 'watch':
      return <WatchCheck episode={episode} />;
    case 'remind':
      return (
        <ReminderToggle
          look="row"
          media={{ mediaItemId: episode.showId, title: episode.showTitle }}
        />
      );
    case 'start':
      return <StartWatchingButton episode={episode} />;
    case 'save':
      return (
        <SaveButton
          media={{
            mediaItemId: episode.showId,
            title: episode.showTitle,
            slug: episode.showSlug,
            type: 'show',
          }}
        />
      );
    case 'none':
      return null;
  }
}

function showHref(episode: CalendarEpisode): string {
  return episode.isTracked
    ? showSeasonRoute(episode.showSlug, episode.seasonNumber)
    : showSeasonRoute(episode.showSlug);
}

function episodeMenu(episode: CalendarEpisode, dict: Dictionary): RowMenu {
  return {
    label: interpolate(dict.calendar.moreActions, { title: episode.showTitle }),
    items: [
      {
        id: 'open',
        label: dict.calendar.openShow,
        icon: ExternalLink,
        href: mediaRoute('show', episode.showSlug),
      },
    ],
  };
}

export const CalendarEpisodeItem = memo(function CalendarEpisodeItem({
  episode,
}: {
  episode: CalendarEpisode;
}) {
  const { dict } = useTranslation();
  const { mode, now, viewer } = useCalendarContext();
  const action = episodeAction(episode, { mode, now, viewer });

  return (
    <li className="min-w-0">
      <MediaRow
        href={showHref(episode)}
        title={episode.showTitle}
        identity={calendarEpisodeCode(episode, dict)}
        imageUrl={tmdbPosterUrl(episode.posterPath, 'w185')}
        status={<EpisodeStatus episode={episode} />}
        action={<EpisodeActionButton episode={episode} action={action} />}
        menu={episodeMenu(episode, dict)}
      />
    </li>
  );
});
