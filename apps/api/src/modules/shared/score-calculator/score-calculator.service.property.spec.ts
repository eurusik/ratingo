import * as fc from 'fast-check';

import {
  ScoreCalculatorService,
  type ScoreInput,
  TMDB_RATING_FALLBACK_MIN_VOTES,
} from './score-calculator.service';

const config = {
  weights: {
    tmdbPopularity: 0.24,
    traktTotalWatchers: 0.16,
    avgRating: 0.25,
    voteConfidence: 0.15,
    freshness: 0.2,
  },
  ratingWeights: { imdb: 0.35, trakt: 0.35, metacritic: 0.15, rottenTomatoes: 0.15 },
  normalization: {
    tmdbPopularityMax: 500,
    traktTotalWatchersMax: 500_000,
    freshnessDecayDays: 180,
    freshnessMinFloor: 0.2,
  },
  liveWatchersBonus: { maxBonus: 0.03, cap: 5000 },
  votePenalty: { minVotes: 10, maxVotes: 50, minMultiplier: 0.85 },
};

const base: ScoreInput = { tmdbPopularity: 100, traktTotalWatchers: 1000 };

describe('ScoreCalculatorService (property-based)', () => {
  const service = new ScoreCalculatorService(config as never);
  const rating = fc.double({ min: 1, max: 10, noNaN: true });

  it('adding a 0-valued rating source never changes the average rating', () => {
    fc.assert(
      fc.property(rating, (imdb) => {
        const without = service.calculate({ ...base, imdbRating: imdb });
        const withZeroTrakt = service.calculate({ ...base, imdbRating: imdb, traktRating: 0 });
        const withZeroAll = service.calculate({
          ...base,
          imdbRating: imdb,
          traktRating: 0,
          metacriticRating: 0,
          rottenTomatoesRating: 0,
        });
        expect(withZeroTrakt.avgRating).toBeCloseTo(without.avgRating, 10);
        expect(withZeroAll.avgRating).toBeCloseTo(without.avgRating, 10);
      }),
    );
  });

  it('imdb=8, trakt=0 averages to 8 (regression)', () => {
    expect(service.calculate({ ...base, imdbRating: 8, traktRating: 0 }).avgRating).toBeCloseTo(8);
  });

  it('the quality score is null or above 0, never 0', () => {
    const optionalRating = fc.option(fc.double({ min: 0, max: 10, noNaN: true }), { nil: null });
    fc.assert(
      fc.property(
        optionalRating,
        optionalRating,
        optionalRating,
        optionalRating,
        (imdbRating, traktRating, metacriticRating, rottenTomatoesRating) => {
          const { qualityScore } = service.calculate({
            ...base,
            imdbRating,
            traktRating,
            metacriticRating,
            rottenTomatoesRating,
          });
          expect(qualityScore === null || qualityScore > 0).toBe(true);
        },
      ),
    );
  });

  it('freshness of a future release is never higher than a release today', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3650 }), (daysAhead) => {
        const future = new Date(Date.now() + daysAhead * 86_400_000);
        const today = service.calculate({ ...base, releaseDate: new Date() });
        const unreleased = service.calculate({ ...base, releaseDate: future });
        expect(unreleased.freshnessScore).toBeLessThanOrEqual(today.freshnessScore);
      }),
    );
  });

  it('totalVotes ignores invalid vote sources and never goes below a valid one', () => {
    const invalidVotes = fc.oneof(
      fc.constant(null),
      fc.constant(undefined),
      fc.constant(Number.NaN),
      fc.integer({ min: -1000, max: 0 }),
    );
    const validVotes = fc.integer({ min: 1, max: 5_000_000 });

    fc.assert(
      fc.property(validVotes, invalidVotes, invalidVotes, (votes, invalidA, invalidB) => {
        const withInvalidImdb = service.calculate({
          ...base,
          imdbVotes: invalidA,
          traktVotes: votes,
        });
        const withOtherInvalidImdb = service.calculate({
          ...base,
          imdbVotes: invalidB,
          traktVotes: votes,
        });

        expect(withInvalidImdb.totalVotes).toBe(votes);
        expect(withOtherInvalidImdb.totalVotes).toBe(withInvalidImdb.totalVotes);
      }),
    );
  });

  it('totalVotes is finite and at least each valid vote source', () => {
    const votes = fc.oneof(
      fc.constant(null),
      fc.constant(undefined),
      fc.constant(Number.NaN),
      fc.integer({ min: -1000, max: 5_000_000 }),
    );

    fc.assert(
      fc.property(votes, votes, (imdbVotes, traktVotes) => {
        const { totalVotes } = service.calculate({ ...base, imdbVotes, traktVotes });

        expect(Number.isFinite(totalVotes)).toBe(true);
        expect(totalVotes).toBeGreaterThanOrEqual(0);
        const largestValidSource = Math.max(
          0,
          ...[imdbVotes, traktVotes].filter(
            (source): source is number => typeof source === 'number' && source > 0,
          ),
        );
        expect(totalVotes).toBeGreaterThanOrEqual(largestValidSource);
      }),
    );
  });

  describe('TMDB rating fallback', () => {
    const tmdbVotes = fc.integer({ min: TMDB_RATING_FALLBACK_MIN_VOTES, max: 50_000 });
    const tooFewVotes = fc.integer({ min: 0, max: TMDB_RATING_FALLBACK_MIN_VOTES - 1 });
    const ownRating = fc.oneof(
      rating.map((value) => ({ imdbRating: value })),
      rating.map((value) => ({ traktRating: value })),
      rating.map((value) => ({ metacriticRating: value * 10 })),
      rating.map((value) => ({ rottenTomatoesRating: value * 10 })),
    );

    it('rates a title with no other ratings by its TMDB rating', () => {
      fc.assert(
        fc.property(rating, tmdbVotes, (tmdbRating, votes) => {
          const { avgRating } = service.calculate({ ...base, tmdbRating, tmdbVotes: votes });
          expect(avgRating).toBeCloseTo(tmdbRating, 10);
        }),
      );
    });

    it('ignores TMDB whenever IMDb, Trakt, Metacritic or Rotten Tomatoes rated the title', () => {
      fc.assert(
        fc.property(ownRating, rating, tmdbVotes, (own, tmdbRating, votes) => {
          const without = service.calculate({ ...base, ...own });
          const withTmdb = service.calculate({ ...base, ...own, tmdbRating, tmdbVotes: votes });
          expect(withTmdb.qualityScore).toBe(without.qualityScore);
        }),
      );
    });

    it('gives no quality score when TMDB has too few votes and nothing else rated the title', () => {
      fc.assert(
        fc.property(rating, tooFewVotes, (tmdbRating, votes) => {
          const fewVotes = service.calculate({ ...base, tmdbRating, tmdbVotes: votes });
          expect(fewVotes.qualityScore).toBeNull();
        }),
      );
    });

    it('never lowers the quality score when the TMDB rating goes up', () => {
      fc.assert(
        fc.property(rating, rating, tmdbVotes, (a, b, votes) => {
          const [low, high] = a <= b ? [a, b] : [b, a];
          const lower = service.calculate({ ...base, tmdbRating: low, tmdbVotes: votes });
          const higher = service.calculate({ ...base, tmdbRating: high, tmdbVotes: votes });
          expect(lower.qualityScore).not.toBeNull();
          expect(higher.qualityScore).toBeGreaterThanOrEqual(lower.qualityScore ?? 0);
        }),
      );
    });

    it('starts at exactly the minimum vote count', () => {
      const atMinimum = service.calculate({
        ...base,
        tmdbRating: 7,
        tmdbVotes: TMDB_RATING_FALLBACK_MIN_VOTES,
      });
      const belowMinimum = service.calculate({
        ...base,
        tmdbRating: 7,
        tmdbVotes: TMDB_RATING_FALLBACK_MIN_VOTES - 1,
      });

      expect(atMinimum.avgRating).toBe(7);
      expect(belowMinimum.qualityScore).toBeNull();
    });

    it('trusts a title at the minimum TMDB votes as much as one with 1000 IMDb votes', () => {
      fc.assert(
        fc.property(rating, (value) => {
          const tmdb = service.calculate({
            ...base,
            tmdbRating: value,
            tmdbVotes: TMDB_RATING_FALLBACK_MIN_VOTES,
          });
          const imdb = service.calculate({ ...base, imdbRating: value, imdbVotes: 1000 });

          expect(tmdb.qualityScore).toBeCloseTo(imdb.qualityScore ?? Number.NaN, 10);
        }),
      );
    });

    it('treats a TMDB rating of 0 or no rating as unrated', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(0, null, undefined, Number.NaN),
          tmdbVotes,
          (tmdbRating, votes) => {
            expect(
              service.calculate({ ...base, tmdbRating, tmdbVotes: votes }).qualityScore,
            ).toBeNull();
          },
        ),
      );
    });

    it('lifts the few-votes penalty by its TMDB votes', () => {
      fc.assert(
        fc.property(
          rating,
          fc.integer({ min: 1000, max: 50_000 }),
          tooFewVotes,
          (tmdbRating, many, few) => {
            const wellVoted = service.calculate({ ...base, tmdbRating, tmdbVotes: many });
            const barelyVoted = service.calculate({ ...base, tmdbRating, tmdbVotes: few });

            expect(wellVoted.totalVotes).toBe(many);
            expect(wellVoted.ratingoScore).toBeGreaterThan(barelyVoted.ratingoScore);
          },
        ),
      );
    });
  });

  describe('unrated titles', () => {
    const popularity = fc.double({ min: 0, max: 1000, noNaN: true });

    it('have no quality score but still get a Ratingo score', () => {
      fc.assert(
        fc.property(popularity, (tmdbPopularity) => {
          const scores = service.calculate({ tmdbPopularity, traktTotalWatchers: 0 });
          expect(scores.qualityScore).toBeNull();
          expect(scores.ratingoScore).toBeGreaterThan(0);
        }),
      );
    });
  });
});
