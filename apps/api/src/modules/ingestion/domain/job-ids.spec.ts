import fc from 'fast-check';

import {
  buildAltTitlesBackfillJobId,
  buildMdblistRatingsJobId,
  buildNewReleaseJobId,
  buildSyncMediaJobId,
  buildTitleCreditsBackfillJobId,
  buildTitleCreditsBackfillRefreshJobId,
  buildUpcomingMovieJobId,
  buildUpcomingRefreshJobId,
} from './job-ids';

// 2025-12-21T19:45:10Z
const FIXED_NOW = 1_766_346_310_000;

describe('job-ids', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('buildSyncMediaJobId', () => {
    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(FIXED_NOW);
    });

    it('daily scope is per UTC day', () => {
      expect(buildSyncMediaJobId('movie', 1, 'daily')).toBe('movie_1_20251221');
    });

    it('window scope uses the explicit dispatch window', () => {
      expect(buildSyncMediaJobId('show', 2, 'window', '2025122116')).toBe('show_2_2025122116');
    });

    it('window scope defaults to the current UTC hour bucket', () => {
      expect(buildSyncMediaJobId('movie', 1, 'window')).toBe('movie_1_2025122119');
    });

    it('window scope differs between 4h dispatch cycles of the same day', () => {
      expect(buildSyncMediaJobId('movie', 1, 'window', '2025122100')).not.toBe(
        buildSyncMediaJobId('movie', 1, 'window', '2025122104'),
      );
    });

    it('oneshot scope is stable', () => {
      expect(buildSyncMediaJobId('movie', 1, 'oneshot')).toBe('movie_1_oneshot');
    });
  });

  describe('buildNewReleaseJobId', () => {
    it('uses a distinct nr prefix that cannot collide with trending ids', () => {
      jest.useFakeTimers().setSystemTime(FIXED_NOW);
      const id = buildNewReleaseJobId(5);
      expect(id).toBe('nr_movie_5_20251221');
      expect(id).not.toBe(buildSyncMediaJobId('movie', 5, 'daily'));
      expect(id).not.toBe(buildSyncMediaJobId('movie', 5, 'window'));
    });
  });

  describe('upcoming movie job ids', () => {
    it('use distinct day-scoped prefixes for import and refresh', () => {
      jest.useFakeTimers().setSystemTime(FIXED_NOW);
      const importId = buildUpcomingMovieJobId(5);
      const refreshId = buildUpcomingRefreshJobId(5);

      expect(importId).toBe('up_movie_5_20251221');
      expect(refreshId).toBe('upr_movie_5_20251221');
      expect(new Set([importId, refreshId, buildNewReleaseJobId(5)]).size).toBe(3);
      expect(importId).not.toBe(buildSyncMediaJobId('movie', 5, 'daily'));
      expect(refreshId).not.toBe(buildSyncMediaJobId('movie', 5, 'window'));
    });
  });

  describe('buildMdblistRatingsJobId', () => {
    it('is keyed by media item and day', () => {
      expect(buildMdblistRatingsJobId('media-1', '20251221')).toBe(
        'backfill-mdblist-ratings_media-1_20251221',
      );
    });

    it('differs for two media items that share a tmdbId', () => {
      expect(buildMdblistRatingsJobId('movie-uuid', '20251221')).not.toBe(
        buildMdblistRatingsJobId('show-uuid', '20251221'),
      );
    });
  });

  describe('buildAltTitlesBackfillJobId', () => {
    it('is keyed by media item id and the given day', () => {
      expect(buildAltTitlesBackfillJobId('item-1', '20251221')).toBe(
        'backfill-alt_item-1_20251221',
      );
    });

    it('gives a movie and a show with the same tmdbId distinct ids', () => {
      expect(buildAltTitlesBackfillJobId('movie-uuid', '20251221')).not.toBe(
        buildAltTitlesBackfillJobId('show-uuid', '20251221'),
      );
    });
  });

  describe('title credits job ids', () => {
    it('names the one-time backfill run by its version', () => {
      expect(buildTitleCreditsBackfillJobId(1)).toBe('backfill-title-credits_v1');
    });

    it('gives each title one backfill refresh per version and never a colon', () => {
      fc.assert(
        fc.property(fc.uuid(), fc.uuid(), fc.integer({ min: 1, max: 99 }), (a, b, version) => {
          const idOfA = buildTitleCreditsBackfillRefreshJobId(a, version);
          expect(idOfA).toBe(buildTitleCreditsBackfillRefreshJobId(a, version));
          expect(idOfA).not.toContain(':');
          expect(idOfA === buildTitleCreditsBackfillRefreshJobId(b, version)).toBe(a === b);
          expect(idOfA).not.toBe(buildTitleCreditsBackfillRefreshJobId(a, version + 1));
        }),
      );
    });
  });
});
