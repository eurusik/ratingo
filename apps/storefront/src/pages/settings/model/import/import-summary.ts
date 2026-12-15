import type { ImportFile, ReadyFile } from './import-file';
import { searchTitleOf, type ImportEpisode, type ImportItem } from './import-item';
import type { PreviewFilter } from './import-wizard';

export const MAX_IMPORT_ITEMS = 10_000;

export interface ImportSummary {
  items: ImportItem[];
  ratings: number;
  watchlist: number;
  watching: number;
  dropped: number;
  episodes: number;
  skippedRows: number;
  ratedShows: number;
  hasUntypedRatings: boolean;
  hasUnratedWatched: boolean;
}

const isReady = (file: ImportFile): file is ReadyFile => file.status === 'ready';
const isWatched = (item: ImportItem) => item.state === 'completed';

const STATE_PRIORITY: Record<ImportItem['state'], number> = {
  planned: 0,
  watching: 1,
  dropped: 2,
  completed: 3,
};
const RATED_PRIORITY = 4;
const EPISODE_YEAR_DRIFT = 1;

function priority(item: ImportItem): number {
  return item.rating !== undefined ? RATED_PRIORITY : STATE_PRIORITY[item.state];
}

function titleKey(item: ImportItem): string {
  return `${item.kind ?? ''}:${searchTitleOf(item)?.toLowerCase() ?? ''}`;
}

function identity(item: ImportItem): string {
  if (item.imdbId) return item.imdbId;
  if (item.tmdbId !== undefined) return `tmdb:${item.tmdbId}`;
  return `title:${item.year ?? ''}:${titleKey(item)}`;
}

function episodeKey({ season, episode }: ImportEpisode): string {
  return `${season}x${episode}`;
}

function unionEpisodes(
  first: readonly ImportEpisode[] | undefined,
  second: readonly ImportEpisode[] | undefined,
): ImportEpisode[] | undefined {
  const all = [...(first ?? []), ...(second ?? [])];
  if (all.length === 0) return undefined;
  const byKey = new Map<string, ImportEpisode>();
  for (const episode of all) {
    const known = byKey.get(episodeKey(episode));
    byKey.set(episodeKey(episode), {
      ...episode,
      watchedAt: episode.watchedAt ?? known?.watchedAt,
    });
  }
  return [...byKey.values()];
}

function mergeItems(current: ImportItem, next: ImportItem): ImportItem {
  const [winner, other] = priority(next) > priority(current) ? [next, current] : [current, next];
  return {
    ...winner,
    notes: winner.notes ?? other.notes,
    episodes: unionEpisodes(winner.episodes, other.episodes),
  };
}

function earlierYear(first: number | undefined, second: number | undefined): number | undefined {
  if (first === undefined) return second;
  if (second === undefined) return first;
  return Math.min(first, second);
}

function isEpisodesOnly(item: ImportItem): boolean {
  return (
    !item.imdbId &&
    item.tmdbId === undefined &&
    item.state === 'watching' &&
    item.rating === undefined &&
    Boolean(item.episodes?.length)
  );
}

function showIndexFor(items: readonly ImportItem[], group: ImportItem): number {
  let found = -1;
  items.forEach((item, index) => {
    const isCandidate =
      titleKey(item) === titleKey(group) &&
      (item.year ?? 0) <= (group.year ?? 0) + EPISODE_YEAR_DRIFT;
    if (isCandidate && (found === -1 || (item.year ?? 0) > (items[found].year ?? 0))) {
      found = index;
    }
  });
  return found;
}

function groupEpisodes(items: readonly ImportItem[]): ImportItem[] {
  const groups = new Map<string, ImportItem>();
  const result: ImportItem[] = [];
  for (const item of items) {
    if (!isEpisodesOnly(item)) {
      result.push(item);
      continue;
    }
    const current = groups.get(titleKey(item));
    groups.set(
      titleKey(item),
      current
        ? {
            ...current,
            year: earlierYear(current.year, item.year),
            episodes: unionEpisodes(current.episodes, item.episodes),
          }
        : item,
    );
  }
  for (const group of groups.values()) {
    const index = showIndexFor(result, group);
    if (index === -1) result.push(group);
    else
      result[index] = {
        ...result[index],
        episodes: unionEpisodes(result[index].episodes, group.episodes),
      };
  }
  return result;
}

export function uniqueItems(items: readonly ImportItem[]): ImportItem[] {
  const byId = new Map<string, ImportItem>();
  for (const item of groupEpisodes(items)) {
    const key = identity(item);
    const current = byId.get(key);
    byId.set(key, current ? mergeItems(current, item) : item);
  }
  return [...byId.values()];
}

const countState = (items: readonly ImportItem[], state: ImportItem['state']) =>
  items.filter((item) => item.state === state).length;

export function summarizeImport(files: readonly ImportFile[]): ImportSummary {
  const ready = files.filter(isReady);
  const items = uniqueItems(ready.flatMap((file) => file.items));
  const watched = items.filter(isWatched);
  const withRating = watched.filter((item) => item.rating !== undefined);
  return {
    items,
    ratings: watched.length,
    watchlist: countState(items, 'planned'),
    watching: countState(items, 'watching'),
    dropped: countState(items, 'dropped'),
    episodes: items.reduce((sum, item) => sum + (item.episodes?.length ?? 0), 0),
    skippedRows: ready.reduce((sum, file) => sum + file.skippedRows, 0),
    ratedShows: withRating.filter((item) => item.kind === 'show').length,
    hasUntypedRatings: withRating.some((item) => item.kind === undefined),
    hasUnratedWatched: withRating.length < watched.length,
  };
}

export function filterItems(items: readonly ImportItem[], filter: PreviewFilter): ImportItem[] {
  if (filter === 'all') return [...items];
  const state = filter === 'ratings' ? 'completed' : 'planned';
  return items.filter((item) => item.state === state);
}
