import { Injectable, Logger } from '@nestjs/common';

import {
  type AnticipatedShowRanking,
  type TraktListsPort,
} from '@/modules/trakt/domain/ports/trakt-lists.port';
import { type TraktRatingsPort } from '@/modules/trakt/domain/ports/trakt-ratings.port';

type WatchersByTmdbId = Map<number, number | null | undefined>;
type TrendingWithWatchers = Array<{ tmdbId: number; watchers: number; rank: number }>;

const unknownWatchers = (): Promise<WatchersByTmdbId> =>
  Promise.resolve(new Map<number, number | null | undefined>());

@Injectable()
export class DisabledTraktRatingsAdapter implements TraktRatingsPort {
  constructor() {
    new Logger(DisabledTraktRatingsAdapter.name).log({
      message: 'trakt.disabled',
      reason: 'TRAKT_CLIENT_ID is not set',
    });
  }

  getMovieRatingsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getShowRatingsByTmdbId(): Promise<null> {
    return Promise.resolve(null);
  }

  getMovieWatchersByTmdbIds(): Promise<WatchersByTmdbId> {
    return unknownWatchers();
  }

  getShowWatchersByTmdbIds(): Promise<WatchersByTmdbId> {
    return unknownWatchers();
  }

  getShowEpisodesForAnalysis(): Promise<null> {
    return Promise.resolve(null);
  }

  getMovieStatsByTmdbId(): Promise<undefined> {
    return Promise.resolve(undefined);
  }

  getShowStatsByTmdbId(): Promise<undefined> {
    return Promise.resolve(undefined);
  }

  getTotalWatchersByTmdbIds(): Promise<WatchersByTmdbId> {
    return unknownWatchers();
  }
}

@Injectable()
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
