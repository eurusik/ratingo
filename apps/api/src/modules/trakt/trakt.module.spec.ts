import { EventEmitterModule } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';

import { TRAKT_LISTS_PORT } from './domain/ports/trakt-lists.port';
import { TRAKT_RATINGS_PORT } from './domain/ports/trakt-ratings.port';
import {
  DisabledTraktListsAdapter,
  DisabledTraktRatingsAdapter,
} from './infrastructure/adapters/disabled-trakt.adapter';
import { TraktListsAdapter } from './infrastructure/adapters/trakt-lists.adapter';
import { TraktRatingsAdapter } from './infrastructure/adapters/trakt-ratings.adapter';
import { TraktModule } from './trakt.module';

const ORIGINAL_ENV = process.env;

const compileWith = async (clientId: string | undefined) => {
  process.env = { ...ORIGINAL_ENV, TRAKT_CLIENT_ID: clientId };
  const moduleRef = await Test.createTestingModule({
    imports: [EventEmitterModule.forRoot(), TraktModule],
  }).compile();
  return {
    ratings: moduleRef.get(TRAKT_RATINGS_PORT),
    lists: moduleRef.get(TRAKT_LISTS_PORT),
  };
};

describe('TraktModule', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it.each([undefined, '', '  '])(
    'boots with disabled adapters when TRAKT_CLIENT_ID is %p',
    async (clientId) => {
      const { ratings, lists } = await compileWith(clientId);

      expect(ratings).toBeInstanceOf(DisabledTraktRatingsAdapter);
      expect(lists).toBeInstanceOf(DisabledTraktListsAdapter);
    },
  );

  it('uses the live adapters when TRAKT_CLIENT_ID is set', async () => {
    const { ratings, lists } = await compileWith('client-id');

    expect(ratings).toBeInstanceOf(TraktRatingsAdapter);
    expect(lists).toBeInstanceOf(TraktListsAdapter);
  });

  it('answers "unknown" from the disabled adapters so stored data is kept', async () => {
    const { ratings, lists } = await compileWith(undefined);

    await expect(ratings.getMovieRatingsByTmdbId(1)).resolves.toBeNull();
    await expect(ratings.getMovieStatsByTmdbId(1)).resolves.toBeNull();
    await expect(ratings.getTotalWatchersByTmdbIds('movie', [1, 2])).resolves.toEqual(
      new Map([
        [1, null],
        [2, null],
      ]),
    );
    await expect(ratings.getShowWatchersByTmdbIds([3])).resolves.toEqual(new Map([[3, null]]));
    await expect(lists.getAnticipatedShows(10)).resolves.toBeNull();
    await expect(lists.getTrendingMoviesWithWatchers(10)).resolves.toEqual([]);
  });
});
