import { UP_NEXT_NEW_EPISODE_WINDOW_MS } from '../constants/up-next.constants';
import {
  type AiredUpNextEpisode,
  type UpNextCandidate,
  type UpNextItem,
  type UpNextList,
} from '../entities/up-next.entity';

import { hasEpisodeAired } from './episode-airing.policy';

export function isNewEpisode(
  airedFromMs: number,
  lastWatchedAtMs: number | null,
  nowMs: number,
): boolean {
  const airedWithinWindow = nowMs - airedFromMs <= UP_NEXT_NEW_EPISODE_WINDOW_MS;
  const airedAfterLastWatch = lastWatchedAtMs === null || airedFromMs > lastWatchedAtMs;
  return airedWithinWindow && airedAfterLastWatch;
}

export function compareUpNextItems(a: UpNextItem, b: UpNextItem): number {
  for (const compare of UP_NEXT_ORDER) {
    const order = compare(a, b);
    if (order !== 0) return order;
  }
  return 0;
}

export function buildUpNext(
  candidates: readonly UpNextCandidate[],
  nowMs: number,
  limit: number,
): UpNextList {
  const items = candidates
    .filter(hasAiredEpisode(nowMs))
    .map((candidate) => toUpNextItem(candidate, nowMs))
    .sort(compareUpNextItems);

  return { items: items.slice(0, limit), total: items.length };
}

function hasAiredEpisode(nowMs: number) {
  return (
    candidate: UpNextCandidate,
  ): candidate is UpNextCandidate & { episode: AiredUpNextEpisode } =>
    hasEpisodeAired(candidate.episode.airedFrom?.getTime() ?? null, nowMs);
}

function toUpNextItem(
  candidate: UpNextCandidate & { episode: AiredUpNextEpisode },
  nowMs: number,
): UpNextItem {
  return {
    ...candidate,
    isNew:
      candidate.rewatch === null &&
      isNewEpisode(
        candidate.episode.airedFrom.getTime(),
        candidate.lastWatchedAt?.getTime() ?? null,
        nowMs,
      ),
  };
}

function newItemsFirst(a: UpNextItem, b: UpNextItem): number {
  return Number(b.isNew) - Number(a.isNew);
}

function latestWatchFirstAmongRest(a: UpNextItem, b: UpNextItem): number {
  if (a.isNew || b.isNew) return 0;
  return latestFirstWithUnknownLast(a.lastWatchedAt, b.lastWatchedAt);
}

function latestAirDateFirst(a: UpNextItem, b: UpNextItem): number {
  return b.episode.airDate.getTime() - a.episode.airDate.getTime();
}

function mediaIdAscending(a: UpNextItem, b: UpNextItem): number {
  if (a.mediaSummary.id === b.mediaSummary.id) return 0;
  return a.mediaSummary.id < b.mediaSummary.id ? -1 : 1;
}

function latestFirstWithUnknownLast(a: Date | null, b: Date | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b.getTime() - a.getTime();
}

const UP_NEXT_ORDER = [
  newItemsFirst,
  latestWatchFirstAmongRest,
  latestAirDateFirst,
  mediaIdAscending,
] as const;
