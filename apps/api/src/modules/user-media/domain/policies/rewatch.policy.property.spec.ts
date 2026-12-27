import * as fc from 'fast-check';

import { USER_MEDIA_STATE_VALUES } from '../entities/user-media-state.entity';

import { isWatchedShow, seasonsDuringRewatch, stateAfterRewatch } from './rewatch.policy';

describe('isWatchedShow', () => {
  it.each(USER_MEDIA_STATE_VALUES)('decides for %s', (state) => {
    expect(isWatchedShow({ state })).toBe(['completed', 'caught_up'].includes(state));
  });
});

describe('stateAfterRewatch', () => {
  it.each([
    [{ isOngoing: false, hasFirstProgress: true, hasNewUnwatchedEpisode: false }, 'completed'],
    [{ isOngoing: true, hasFirstProgress: true, hasNewUnwatchedEpisode: false }, 'caught_up'],
    [{ isOngoing: true, hasFirstProgress: true, hasNewUnwatchedEpisode: true }, 'watching'],
    [{ isOngoing: true, hasFirstProgress: false, hasNewUnwatchedEpisode: true }, 'completed'],
    [{ isOngoing: true, hasFirstProgress: false, hasNewUnwatchedEpisode: false }, 'completed'],
    [{ isOngoing: false, hasFirstProgress: false, hasNewUnwatchedEpisode: true }, 'completed'],
  ])('%j gives %s', (facts, state) => {
    expect(stateAfterRewatch(facts)).toBe(state);
  });
});

describe('seasonsDuringRewatch', () => {
  it('shows the rewatch for its episodes and the first watch for the newer ones', () => {
    const seasons = seasonsDuringRewatch(
      [
        { seasonNumber: 1, watchedCount: 2, totalCount: 2, watchedEpisodeIds: ['s1e1', 's1e2'] },
        { seasonNumber: 2, watchedCount: 1, totalCount: 2, watchedEpisodeIds: ['s2e1'] },
      ],
      {
        episodes: [
          { episodeId: 's1e1', seasonNumber: 1, isWatched: true },
          { episodeId: 's1e2', seasonNumber: 1, isWatched: false },
        ],
      },
    );

    expect(seasons).toEqual([
      { seasonNumber: 1, watchedCount: 1, totalCount: 2, watchedEpisodeIds: ['s1e1'] },
      { seasonNumber: 2, watchedCount: 1, totalCount: 2, watchedEpisodeIds: ['s2e1'] },
    ]);
  });

  it('counts every episode of the show once, whatever was watched', () => {
    const episodeArb = fc.record({
      seasonNumber: fc.integer({ min: 1, max: 4 }),
      isFirstWatched: fc.boolean(),
      isRepeated: fc.boolean(),
      isWatchedAgain: fc.boolean(),
    });

    fc.assert(
      fc.property(fc.array(episodeArb, { maxLength: 60 }), (drawn) => {
        const all = drawn.map((episode, index) => ({ ...episode, episodeId: `e${index}` }));
        const numbers = [...new Set(all.map(({ seasonNumber }) => seasonNumber))];
        const first = numbers.map((seasonNumber) => {
          const own = all.filter((episode) => episode.seasonNumber === seasonNumber);
          const watchedEpisodeIds = own
            .filter(({ isFirstWatched }) => isFirstWatched)
            .map(({ episodeId }) => episodeId);
          return {
            seasonNumber,
            totalCount: own.length,
            watchedCount: watchedEpisodeIds.length,
            watchedEpisodeIds,
          };
        });

        const seasons = seasonsDuringRewatch(first, {
          episodes: all
            .filter(({ isRepeated }) => isRepeated)
            .map(({ episodeId, seasonNumber, isWatchedAgain }) => ({
              episodeId,
              seasonNumber,
              isWatched: isWatchedAgain,
            })),
        });

        const expected = all
          .filter((episode) =>
            episode.isRepeated ? episode.isWatchedAgain : episode.isFirstWatched,
          )
          .map(({ episodeId }) => episodeId);
        expect(seasons.flatMap((season) => season.watchedEpisodeIds).sort()).toEqual(
          expected.sort(),
        );
        for (const season of seasons) {
          expect(season.watchedCount).toBe(season.watchedEpisodeIds.length);
          expect(season.watchedCount).toBeLessThanOrEqual(season.totalCount);
        }
      }),
    );
  });
});
