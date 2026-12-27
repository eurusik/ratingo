import type { UpNextItem } from '@/shared/api';

interface ItemShape {
  id: string;
  title?: string;
  season?: number;
  episode?: number;
  airDate?: string;
  isNew?: boolean;
  remainingAired?: number;
  isSeasonFinale?: boolean;
  nextAirDate?: string | null;
  rewatch?: UpNextItem['rewatch'];
}

export function upNextItem({
  id,
  title = `Серіал ${id}`,
  season = 1,
  episode = 1,
  airDate = '2026-12-09T20:00:00.000Z',
  isNew = false,
  remainingAired = 3,
  isSeasonFinale = false,
  nextAirDate = null,
  rewatch = null,
}: ItemShape): UpNextItem {
  return {
    mediaSummary: { id, type: 'show', title, slug: `show-${id}`, poster: null },
    episode: { id: `${id}-s${season}e${episode}`, season, episode, airDate, airedFrom: airDate },
    isNew,
    rewatch,
    remainingAired,
    nextAirDate,
    isSeasonFinale,
    lastWatchedAt: null,
  };
}
