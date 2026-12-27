'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import {
  CALENDAR_QUERY_KEY,
  countEpisodes,
  episodeCode,
  episodeShortCode,
  summarizeProgress,
  unwatchedAired,
  unwatchedThrough,
  withoutEpisodes,
  useSetEpisodesWatched,
  useShowProgress,
  watchedIn,
  type Episode,
  type Season,
  type ShowProgressSummary,
  type ShowProgressView,
  type WatchChange,
} from '@/entities/episode';
import { useLibraryListsStore, useLibraryStore, useMediaStateStore } from '@/entities/library';
import { SUBSCRIPTIONS_KEY } from '@/entities/subscription';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, onUndoOutdated, track, useClientNow } from '@/shared/lib';

const NOTICE_VISIBLE_MS = 8000;

type TrackedAction =
  | 'toggle'
  | 'mark_only'
  | 'mark_season'
  | 'reset_season'
  | 'reset_all'
  | 'catch_up'
  | 'mark_through';

export interface EpisodesShow {
  showId: string;
  mediaItemId: string;
  seasons: Season[];
}

interface NoticeAction {
  label: string;
  change: WatchChange;
}

interface EpisodeNotice {
  id: number;
  message: string;
  undo: WatchChange;
  narrow?: NoticeAction;
}

export interface EpisodesTracker {
  now: number;
  watched: ReadonlySet<string>;
  summary: ShowProgressSummary;
  rewatch: ShowProgressView['rewatch'];
  passSeasons: readonly Season[];
  newEpisode?: Episode;
  canTrack: boolean;
  isResolving: boolean;
  notice?: EpisodeNotice;
  holdNotice: (isHeld: boolean) => void;
  undoNotice: () => void;
  narrowNotice: () => void;
  toggle: (episode: Episode, isWatched: boolean) => void;
  markOnly: (episode: Episode) => void;
  rangeThrough: (episode: Episode) => Episode[];
  markSeason: (season: Season) => void;
  resetSeason: (season: Season) => void;
  resetAll: () => void;
  catchUp: () => void;
  markThrough: (episode: Episode) => void;
}

function opposite(change: WatchChange): WatchChange {
  return { episodeIds: change.episodeIds, watched: !change.watched };
}

function episodeById(seasons: readonly Season[], id: string): Episode | undefined {
  return seasons.flatMap((season) => season.episodes).find((episode) => episode.id === id);
}

function seasonsOfEpisode(seasons: readonly Season[], episode: Episode): Season[] {
  return seasons.filter((season) => season.number === episode.seasonNumber);
}

function useViewingPass(
  seasons: readonly Season[],
  { rewatch, watched }: ShowProgressView,
  now: number,
) {
  return useMemo(() => {
    const newIds: ReadonlySet<string> = new Set(rewatch?.newEpisodeIds);
    const coveredSeasons = withoutEpisodes(seasons, newIds);
    const passSeasons = coveredSeasons.length > 0 ? coveredSeasons : seasons;
    const newEpisodeId = unwatchedAired(seasons, watched, now).find((id) => newIds.has(id));
    return {
      newIds,
      passSeasons,
      summary: summarizeProgress(passSeasons, watched, now),
      newEpisode: newEpisodeId === undefined ? undefined : episodeById(seasons, newEpisodeId),
    };
  }, [seasons, rewatch, watched, now]);
}

function useNotice(mediaItemId: string) {
  const [current, setCurrent] = useState<EpisodeNotice>();
  const [isHeld, setHeld] = useState(false);
  const nextId = useRef(0);

  useEffect(() => {
    if (!current || isHeld) return;
    const timer = setTimeout(() => setCurrent(undefined), NOTICE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [current, isHeld]);

  const show = (message: string, undo: WatchChange, narrow?: NoticeAction) => {
    nextId.current += 1;
    setHeld(false);
    setCurrent({ id: nextId.current, message, undo, narrow });
  };

  const clear = useCallback(() => {
    setHeld(false);
    setCurrent(undefined);
  }, []);

  useEffect(() => onUndoOutdated(mediaItemId, clear), [mediaItemId, clear]);

  return { current, show, hold: setHeld, clear };
}

export function useEpisodesTracker({
  showId,
  mediaItemId,
  seasons,
}: EpisodesShow): EpisodesTracker {
  const { dict, locale } = useTranslation();
  const labels = dict.episodes.notice;
  const now = useClientNow();
  const mediaStateStore = useMediaStateStore();
  const lists = useLibraryListsStore();
  const saveStatuses = useLibraryStore();
  const queryClient = useQueryClient();
  const progress = useShowProgress(showId);
  const { watched, rewatch, canTrack, isResolving } = progress;
  const { newIds, passSeasons, summary, newEpisode } = useViewingPass(seasons, progress, now);
  const notice = useNotice(mediaItemId);
  const setWatched = useSetEpisodesWatched({
    showId,
    seasons,
    onSynced: () => {
      mediaStateStore.refresh(mediaItemId);
      saveStatuses.refresh(mediaItemId);
      void lists.refresh();
      void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY });
      void queryClient.invalidateQueries({ queryKey: CALENDAR_QUERY_KEY });
    },
    onFailed: () => {
      notice.clear();
      toast.danger(labels.failed);
    },
  });

  const apply = (
    action: TrackedAction,
    change: WatchChange,
    message: string,
    narrow?: NoticeAction,
  ) => {
    if (change.episodeIds.length === 0) return;
    closeUndoToast(mediaItemId);
    setWatched(change, () => track('episode_mark', { action, origin: 'sheet' }));
    notice.show(message, opposite(change), narrow);
  };

  const markRange = (episode: Episode, episodeIds: string[]) => {
    const first = episodeById(seasons, episodeIds[0]) ?? episode;
    const others = episodeIds.filter((id) => id !== episode.id);
    apply(
      'toggle',
      { episodeIds, watched: true },
      interpolate(labels.range, {
        from: episodeShortCode(first, dict),
        to: episodeShortCode(episode, dict),
      }),
      {
        label: interpolate(labels.onlyThis, { episode: episodeShortCode(episode, dict) }),
        change: { episodeIds: others, watched: false },
      },
    );
  };

  const unwatchedOfSamePass = (scope: readonly Season[], episode: Episode) => {
    const isNew = (id: string | undefined) => id !== undefined && newIds.has(id);
    return unwatchedThrough(scope, episode, watched, now).filter(
      (id) => isNew(id) === isNew(episode.id),
    );
  };

  const unwatchedIdsThrough = (episode: Episode) =>
    unwatchedOfSamePass(seasonsOfEpisode(seasons, episode), episode);

  const rangeThrough = (episode: Episode): Episode[] =>
    unwatchedIdsThrough(episode).flatMap((id) => episodeById(seasons, id) ?? []);

  const toggle = (episode: Episode, isWatched: boolean) => {
    if (episode.id === undefined) return;
    const code = episodeCode(episode, dict);
    if (!isWatched) {
      apply(
        'toggle',
        { episodeIds: [episode.id], watched: false },
        interpolate(labels.unwatched, { code }),
      );
      return;
    }
    const episodeIds = unwatchedIdsThrough(episode);
    if (episodeIds.length > 1) {
      markRange(episode, episodeIds);
      return;
    }
    apply(
      'toggle',
      { episodeIds: [episode.id], watched: true },
      interpolate(labels.watched, { code }),
    );
  };

  const markOnly = (episode: Episode) => {
    if (episode.id === undefined) return;
    apply(
      'mark_only',
      { episodeIds: [episode.id], watched: true },
      interpolate(labels.watched, { code: episodeCode(episode, dict) }),
    );
  };

  const markSeason = (season: Season) =>
    apply(
      'mark_season',
      { episodeIds: unwatchedAired([season], watched, now), watched: true },
      interpolate(labels.seasonWatched, { number: season.number }),
    );

  const resetSeason = (season: Season) =>
    apply(
      'reset_season',
      { episodeIds: watchedIn(season, watched), watched: false },
      interpolate(labels.seasonReset, { number: season.number }),
    );

  const resetAll = () =>
    apply(
      'reset_all',
      { episodeIds: seasons.flatMap((season) => watchedIn(season, watched)), watched: false },
      labels.allReset,
    );

  const catchUp = () => {
    const episodeIds = unwatchedAired(seasons, watched, now);
    apply(
      'catch_up',
      { episodeIds, watched: true },
      interpolate(labels.caughtUp, { episodes: countEpisodes(episodeIds.length, dict, locale) }),
    );
  };

  const markThrough = (episode: Episode) =>
    apply(
      'mark_through',
      { episodeIds: unwatchedOfSamePass(seasons, episode), watched: true },
      interpolate(labels.pickedUntil, { code: episodeCode(episode, dict) }),
    );

  const runNoticeAction = (change: WatchChange | undefined) => {
    if (change) setWatched(change);
    notice.clear();
  };

  return {
    now,
    watched,
    summary,
    rewatch,
    passSeasons,
    newEpisode,
    canTrack,
    isResolving,
    notice: notice.current,
    holdNotice: notice.hold,
    undoNotice: () => runNoticeAction(notice.current?.undo),
    narrowNotice: () => runNoticeAction(notice.current?.narrow?.change),
    toggle,
    markOnly,
    rangeThrough,
    markSeason,
    resetSeason,
    resetAll,
    catchUp,
    markThrough,
  };
}
