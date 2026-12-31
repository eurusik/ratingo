import * as fc from 'fast-check';

import { middayUtcOfCalendarDate } from '@/common/utils/date.util';
import type { EpisodePlace, NormalizedMedia } from '@/modules/shared/contracts';

import { losesAiredEpisodes } from './written-seasons.utils';

const NOW = middayUtcOfCalendarDate('2026-12-31');
const AIRED = middayUtcOfCalendarDate('2026-01-01');

const places = fc.uniqueArray(
  fc.record({
    seasonNumber: fc.integer({ min: 1, max: 4 }),
    number: fc.integer({ min: 1, max: 6 }),
  }),
  { selector: keyOf, maxLength: 24 },
);

function keyOf({ seasonNumber, number }: EpisodePlace): string {
  return `${seasonNumber}:${number}`;
}

function listing(listed: readonly EpisodePlace[]): NormalizedMedia['details'] {
  const numbers = [...new Set(listed.map(({ seasonNumber }) => seasonNumber))];
  return {
    totalSeasons: numbers.length,
    seasons: numbers.map((seasonNumber) => ({
      number: seasonNumber,
      episodes: listed
        .filter((place) => place.seasonNumber === seasonNumber)
        .map(({ number }) => ({ number, title: `Episode ${number}`, airDate: AIRED })),
    })),
  };
}

describe('losesAiredEpisodes properties', () => {
  it('lets a full list through whatever is stored of it', () => {
    fc.assert(
      fc.property(places, fc.func(fc.boolean()), (listed, isStored) => {
        expect(losesAiredEpisodes(listing(listed), listed.filter(isStored), NOW)).toBe(false);
      }),
    );
  });

  it('never leaves fewer aired episodes than there were', () => {
    fc.assert(
      fc.property(places, places, (stored, listed) => {
        const isKept = losesAiredEpisodes(listing(listed), stored, NOW);
        const left = isKept || listed.length === 0 ? [...stored, ...listed] : listed;

        expect(new Set(left.map(keyOf)).size).toBeGreaterThanOrEqual(stored.length);
      }),
    );
  });
});
