'use client';

import { ExternalLink, Pause, Trash2, X } from 'lucide-react';
import { pluralize } from '@ratingo/web-core/lib';
import { episodeCode } from '@/entities/episode';
import { mediaIdentity } from '@/entities/media';
import { ReminderToggle } from '@/features/media-reminder';
import { mediaRoute, SERVICE_TIME_ZONE } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { MediaRow, RowCheckButton, RowStatus, type RowMenu } from '@/shared/ui';
import { daysFromToday } from '../model/episode-days';
import type { LibraryActions } from '../model/library-actions';
import { type LibraryTitle } from '../model/library-title';
import {
  remainingEpisodes,
  type FreshRow,
  type NextEpisode,
  type NextRow,
  type WaitingRow,
} from '../model/watching-sections';

function codeOf(episode: NextEpisode, dict: Dictionary): string {
  return episodeCode({ seasonNumber: episode.seasonNumber, number: episode.episodeNumber }, dict);
}

function relativeDay(airDate: string | undefined, now: number, locale: string): string {
  if (!airDate) return '';
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    daysFromToday(airDate, now),
    'day',
  );
}

function shortDate(isoDate: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: SERVICE_TIME_ZONE,
  }).format(new Date(isoDate));
}

function useWatchingMenu(title: LibraryTitle, actions: LibraryActions): RowMenu {
  const { dict } = useTranslation();
  const pause = {
    id: 'pause',
    label: dict.my.actions.pause,
    icon: Pause,
    onAction: () => actions.pause(title),
  };
  const drop = {
    id: 'drop',
    label: dict.my.actions.drop,
    icon: X,
    isDanger: true,
    onAction: () => actions.drop(title),
  };

  return {
    label: interpolate(dict.my.actions.more, { title: title.title }),
    items: [
      pause,
      drop,
      {
        id: 'open',
        label: dict.my.actions.open,
        icon: ExternalLink,
        href: mediaRoute(title.type, title.slug),
      },
    ],
    destructive: {
      id: 'remove',
      label: dict.library.remove,
      icon: Trash2,
      onAction: () => actions.removeFromLibrary(title, 'watching'),
    },
    swipe: [pause, drop],
  };
}

interface EpisodeCheckProps {
  title: LibraryTitle;
  episodeId: string;
  code: string;
  actions: LibraryActions;
}

function EpisodeCheck({ title, episodeId, code, actions }: EpisodeCheckProps) {
  const { dict } = useTranslation();

  return (
    <RowCheckButton
      label={interpolate(dict.my.actions.markEpisode, { title: title.title, code })}
      onCheck={() => actions.markEpisodeWatched({ title, episodeId, code })}
    />
  );
}

interface RowProps<T> {
  row: T;
  actions: LibraryActions;
  now: number;
}

export function FreshEpisodeRow({ row, actions, now }: RowProps<FreshRow>) {
  const { dict, locale } = useTranslation();
  const { title, episode } = row;
  const code = codeOf(episode, dict);
  const menu = useWatchingMenu(title, actions);

  return (
    <MediaRow
      href={mediaRoute(title.type, title.slug)}
      title={title.title}
      imageUrl={title.imageUrl}
      identity={code}
      status={
        <RowStatus tone="new">
          {interpolate(dict.my.watching.aired, {
            when: relativeDay(episode.airDate, now, locale),
          })}
        </RowStatus>
      }
      action={
        <EpisodeCheck title={title} episodeId={episode.episodeId} code={code} actions={actions} />
      }
      menu={menu}
    />
  );
}

export function NextEpisodeRow({ row, actions }: Omit<RowProps<NextRow>, 'now'>) {
  const { dict, locale } = useTranslation();
  const { title, episode } = row;
  const code = episode ? codeOf(episode, dict) : undefined;
  const episodeId = episode?.episodeId;
  const remaining = remainingEpisodes(row);
  const menu = useWatchingMenu(title, actions);

  return (
    <MediaRow
      href={mediaRoute(title.type, title.slug)}
      title={title.title}
      imageUrl={title.imageUrl}
      identity={code ?? mediaIdentity(title, dict)}
      status={
        remaining > 0 ? (
          <RowStatus>
            {interpolate(pluralize(remaining, dict.my.watching.remaining, locale), {
              count: remaining,
            })}
          </RowStatus>
        ) : null
      }
      progress={
        row.total > 0
          ? {
              value: Math.min(row.watched, row.total),
              max: row.total,
              label: interpolate(dict.my.watching.progressLabel, {
                watched: row.watched,
                total: row.total,
              }),
            }
          : undefined
      }
      action={
        episodeId && code ? (
          <EpisodeCheck title={title} episodeId={episodeId} code={code} actions={actions} />
        ) : null
      }
      menu={menu}
    />
  );
}

export function WaitingRowItem({ row, actions, now }: RowProps<WaitingRow>) {
  const { dict, locale } = useTranslation();
  const { title, episode } = row;
  const airDate = episode?.airDate;
  const isUpcoming = airDate !== undefined && Date.parse(airDate) > now;
  const date = isUpcoming ? shortDate(airDate, locale) : undefined;
  const menu = useWatchingMenu(title, actions);

  return (
    <MediaRow
      href={mediaRoute(title.type, title.slug)}
      title={title.title}
      imageUrl={title.imageUrl}
      identity={episode ? codeOf(episode, dict) : mediaIdentity(title, dict)}
      status={date ? <RowStatus>{interpolate(dict.my.watching.nextOn, { date })}</RowStatus> : null}
      action={
        <ReminderToggle look="row" media={{ mediaItemId: title.mediaItemId, title: title.title }} />
      }
      menu={menu}
    />
  );
}
