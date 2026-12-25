import * as fc from 'fast-check';

import { episodeAiredFrom, startOfEpisodeDay, startOfNextEpisodeDay } from './episode-airing';

const HOUR_MS = 60 * 60 * 1000;
const modernInstant = fc.date({
  min: new Date('2000-01-01T00:00:00Z'),
  max: new Date('2040-01-01T00:00:00Z'),
  noInvalidDate: true,
});

function isAiredAt(airDate: Date, now: Date): boolean {
  const airedFrom = episodeAiredFrom({ airDate, airDateDayOnly: true });
  return airedFrom !== null && airedFrom <= now;
}

describe('episodeAiredFrom', () => {
  it('opens a day-only episode at midnight in Kyiv', () => {
    expect(
      episodeAiredFrom({ airDate: new Date('2026-12-25T12:00:00Z'), airDateDayOnly: true }),
    ).toEqual(new Date('2026-12-24T22:00:00Z'));
  });

  it.each([
    ['Kamchatka', '2026-12-25T00:00:00Z'],
    ['Auckland', '2026-12-24T23:00:00Z'],
    ['New York', '2026-12-25T17:00:00Z'],
  ])('reads a local noon in %s as the same air day', (_place, airDate) => {
    expect(episodeAiredFrom({ airDate: new Date(airDate), airDateDayOnly: true })).toEqual(
      new Date('2026-12-24T22:00:00Z'),
    );
  });

  it.each([false, null])('keeps an exact instant when the day-only mark is %s', (dayOnly) => {
    fc.assert(
      fc.property(modernInstant, (airDate) => {
        expect(episodeAiredFrom({ airDate, airDateDayOnly: dayOnly })).toEqual(airDate);
      }),
    );
  });

  it('knows no opening time for an undated episode', () => {
    expect(episodeAiredFrom({ airDate: null, airDateDayOnly: true })).toBeNull();
  });
});

describe('startOfEpisodeDay', () => {
  it.each([
    ['spring clock change', '2026-03-29T12:00:00Z', '2026-03-28T22:00:00Z', 23],
    ['autumn clock change', '2026-10-25T12:00:00Z', '2026-10-24T21:00:00Z', 25],
    ['a day before 1970', '1955-06-01T12:00:00Z', '1955-05-31T21:00:00Z', 24],
    ['an ordinary summer day', '2026-07-01T12:00:00Z', '2026-06-30T21:00:00Z', 24],
  ])('handles %s', (_name, instant, start, hours) => {
    const day = new Date(instant);

    expect(startOfEpisodeDay(day)).toEqual(new Date(start));
    expect(startOfNextEpisodeDay(day).getTime() - startOfEpisodeDay(day).getTime()).toBe(
      hours * HOUR_MS,
    );
  });

  it('puts every instant inside its own day', () => {
    fc.assert(
      fc.property(modernInstant, (instant) => {
        expect(startOfEpisodeDay(instant).getTime()).toBeLessThanOrEqual(instant.getTime());
        expect(startOfNextEpisodeDay(instant).getTime()).toBeGreaterThan(instant.getTime());
      }),
    );
  });

  it('agrees with the cutoff the SQL condition uses', () => {
    fc.assert(
      fc.property(modernInstant, modernInstant, (airDate, now) => {
        expect(isAiredAt(airDate, now)).toBe(airDate < startOfNextEpisodeDay(now));
      }),
    );
  });
});
