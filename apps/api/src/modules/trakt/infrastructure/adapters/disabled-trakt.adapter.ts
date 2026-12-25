import { Logger } from '@nestjs/common';

import { TRAKT_DISABLED_REASON } from '@/config/trakt.config';
import {
  type AnticipatedShowRanking,
  type TraktListsPort,
} from '@/modules/trakt/domain/ports/trakt-lists.port';
import { type TraktRatingsPort } from '@/modules/trakt/domain/ports/trakt-ratings.port';

type WatchersByTmdbId = Map<number, number | null | undefined>;
type TrendingWithWatchers = Array<{ tmdbId: number; watchers: number; rank: number }>;

const unknownFor = (tmdbIds: number[]): Promise<WatchersByTmdbId> =>
  Promise.resolve(new Map<number, number | null | undefined>(tmdbIds.map((id) => [id, null])));

export class DisabledTraktRatingsAdapter implements TraktRatingsPort {
  constructor() {
    new Logger(DisabledTraktRatingsAdapter.name).log({
      message: 'trakt.disabled',
      reason: TRAKT_DISABLED_REASON,
    });
  }

  getEpisodeActivity(): Promise<null> {
    return Promise.resolve(null);
  }

  getMovieRatingsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getShowRatingsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getMovieWatchersByTmdbIds(tmdbIds: number[]): Promise<WatchersByTmdbId> {
    return unknownFor(tmdbIds);
  }

  getShowWatchersByTmdbIds(tmdbIds: number[]): Promise<WatchersByTmdbId> {
    return unknownFor(tmdbIds);
  }

  getShowEpisodesForAnalysis(): Promise<null> {
    return Promise.resolve(null);
  }

  getMovieStatsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getShowStatsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getTotalWatchersByTmdbIds(_type: 'movie' | 'show', tmdbIds: number[]): Promise<WatchersByTmdbId> {
    return unknownFor(tmdbIds);
  }
}

export class DisabledTraktListsAdapter implements TraktListsPort {
  getTrendingMoviesWithWatchers(): Promise<TrendingWithWatchers> {
    return Promise.resolve([]);
  }

  getTrendingShowsWithWatchers(): Promise<TrendingWithWatchers> {
    return Promise.resolve([]);
  }

  getAnticipatedShows(): Promise<AnticipatedShowRanking[] | null> {
    return Promise.resolve(null);
  }
}
