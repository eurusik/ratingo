import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { UP_NEXT_NEW_EPISODE_WINDOW_MS } from '../constants/up-next.constants';
import { type UpNextCandidate, type UpNextItem } from '../entities/up-next.entity';

import { buildUpNext, compareUpNextItems, isNewEpisode } from './up-next.policy';

const NOW = addUtcDays(utcDateFromDayId('20261211'), 0.5);
const NOW_MS = NOW.getTime();
const SPAN_DAYS = 210;
const HOURS_PER_DAY = 24;
const HOURS_FROM_KYIV_MIDNIGHT_TO_PLACEHOLDER = 19;

const dateAroundNowArb = fc.date({
  min: addUtcDays(NOW, -SPAN_DAYS),
  max: addUtcDays(NOW, SPAN_DAYS),
  noInvalidDate: true,
});
const pastDateArb = fc.date({ min: addUtcDays(NOW, -SPAN_DAYS), max: NOW, noInvalidDate: true });
const sharedDateArb = fc.constantFrom(addUtcDays(NOW, -14), addUtcDays(NOW, -21));

function candidateArb(
  lastWatchedArb: fc.Arbitrary<Date | null>,
  airDateArb: fc.Arbitrary<Date | null> = fc.option(dateAroundNowArb, { nil: null }),
): fc.Arbitrary<UpNextCandidate> {
  return fc.record({
    mediaSummary: fc.record({
      id: fc.uuid(),
      type: fc.constant(MediaType.SHOW),
      title: fc.string(),
      slug: fc.string(),
      poster: fc.constant(null),
    }),
    episode: fc
      .record({
        id: fc.uuid(),
        season: fc.integer({ min: 1, max: 20 }),
        episode: fc.integer({ min: 1, max: 30 }),
        airDate: airDateArb,
        hoursOpenBeforeAirDate: fc.constantFrom(0, HOURS_FROM_KYIV_MIDNIGHT_TO_PLACEHOLDER),
      })
      .map(({ hoursOpenBeforeAirDate, ...episode }) => ({
        ...episode,
        airedFrom:
          episode.airDate && addUtcDays(episode.airDate, -hoursOpenBeforeAirDate / HOURS_PER_DAY),
      })),
    remainingAired: fc.nat({ max: 200 }),
    nextAirDate: fc.option(dateAroundNowArb, { nil: null }),
    isSeasonFinale: fc.boolean(),
    lastWatchedAt: lastWatchedArb,
    rewatch: fc.option(fc.record({ viewingId: fc.uuid(), number: fc.integer({ min: 2 }) }), {
      nil: null,
    }),
  });
}

const candidatesArb = fc.uniqueArray(candidateArb(fc.option(pastDateArb, { nil: null })), {
  selector: (c) => c.mediaSummary.id,
  maxLength: 40,
});
const bulkImportedArb = fc.uniqueArray(candidateArb(sharedDateArb, sharedDateArb), {
  selector: (c) => c.mediaSummary.id,
  maxLength: 40,
});
const limitArb = fc.integer({ min: 1, max: 50 });

function adjacentPairs(items: UpNextItem[]): Array<[UpNextItem, UpNextItem]> {
  return items.slice(1).map((item, index) => [items[index], item]);
}

function everything(candidates: UpNextCandidate[]): UpNextItem[] {
  return buildUpNext(candidates, NOW_MS, candidates.length).items;
}

describe('buildUpNext - property tests', () => {
  it('keeps only shows whose next episode has aired and counts them all in total', () => {
    fc.assert(
      fc.property(candidatesArb, limitArb, (candidates, limit) => {
        const aired = candidates.filter(
          (c) => c.episode.airedFrom !== null && c.episode.airedFrom.getTime() <= NOW_MS,
        );
        const result = buildUpNext(candidates, NOW_MS, limit);

        expect(result.total).toBe(aired.length);
        expect(result.items).toHaveLength(Math.min(limit, aired.length));
        result.items.forEach((item) =>
          expect(item.episode.airedFrom.getTime()).toBeLessThanOrEqual(NOW_MS),
        );
      }),
    );
  });

  it('returns the first page of the full order', () => {
    fc.assert(
      fc.property(candidatesArb, limitArb, (candidates, limit) => {
        const page = buildUpNext(candidates, NOW_MS, limit).items;
        expect(page).toEqual(everything(candidates).slice(0, limit));
      }),
    );
  });

  it('does not depend on the order the candidates arrive in', () => {
    fc.assert(
      fc.property(
        candidatesArb.chain((candidates) =>
          fc.tuple(
            fc.constant(candidates),
            fc.shuffledSubarray(candidates, { minLength: candidates.length }),
          ),
        ),
        ([candidates, shuffled]) => {
          expect(everything(shuffled)).toEqual(everything(candidates));
        },
      ),
    );
  });

  it('marks an item new exactly when it is no rewatch and its episode aired within the window and after the last watch', () => {
    fc.assert(
      fc.property(candidatesArb, (candidates) => {
        everything(candidates).forEach((item) => {
          const airMs = item.episode.airedFrom.getTime();
          const lastMs = item.lastWatchedAt?.getTime() ?? null;
          const expected =
            item.rewatch === null &&
            NOW_MS - airMs <= UP_NEXT_NEW_EPISODE_WINDOW_MS &&
            (lastMs === null || airMs > lastMs);
          expect(item.isNew).toBe(expected);
        });
      }),
    );
  });

  it('puts every new item before every other item, newest air date first', () => {
    fc.assert(
      fc.property(candidatesArb, (candidates) => {
        const items = everything(candidates);
        const newFlags = items.map((item) => item.isNew);
        const newAirDates = items
          .filter((item) => item.isNew)
          .map((item) => item.episode.airDate.getTime());

        expect(newFlags).toEqual([...newFlags].sort((a, b) => Number(b) - Number(a)));
        expect(newAirDates).toEqual([...newAirDates].sort((a, b) => b - a));
      }),
    );
  });

  it('orders the rest by last watch, latest first, with never-watched shows last', () => {
    fc.assert(
      fc.property(candidatesArb, (candidates) => {
        const lastWatches = everything(candidates)
          .filter((item) => !item.isNew)
          .map((item) => item.lastWatchedAt?.getTime() ?? Number.NEGATIVE_INFINITY);

        expect(lastWatches).toEqual([...lastWatches].sort((a, b) => b - a));
      }),
    );
  });

  it('breaks a shared last watch time by the next episode air date, latest first, then by id', () => {
    fc.assert(
      fc.property(bulkImportedArb, (candidates) => {
        const outOfOrder = adjacentPairs(everything(candidates)).filter(([a, b]) => {
          const sharesLastWatch =
            !a.isNew && !b.isNew && a.lastWatchedAt?.getTime() === b.lastWatchedAt?.getTime();
          const airA = a.episode.airDate.getTime();
          const airB = b.episode.airDate.getTime();
          const inOrder = airA > airB || (airA === airB && a.mediaSummary.id < b.mediaSummary.id);
          return sharesLastWatch && !inOrder;
        });

        expect(outOfOrder).toEqual([]);
      }),
    );
  });

  it('is a strict total order on distinct shows', () => {
    fc.assert(
      fc.property(candidatesArb, (candidates) => {
        adjacentPairs(everything(candidates)).forEach(([a, b]) => {
          expect(compareUpNextItems(a, b)).toBeLessThan(0);
          expect(compareUpNextItems(b, a)).toBeGreaterThan(0);
        });
      }),
    );
  });
});

describe('isNewEpisode', () => {
  const lastWatchMs = NOW_MS - UP_NEXT_NEW_EPISODE_WINDOW_MS;

  it('treats an episode aired exactly at the window edge as new', () => {
    expect(isNewEpisode(NOW_MS - UP_NEXT_NEW_EPISODE_WINDOW_MS, null, NOW_MS)).toBe(true);
  });

  it('treats an episode aired a millisecond before the window as not new', () => {
    expect(isNewEpisode(NOW_MS - UP_NEXT_NEW_EPISODE_WINDOW_MS - 1, null, NOW_MS)).toBe(false);
  });

  it('treats an episode aired at the moment of the last watch as not new', () => {
    expect(isNewEpisode(lastWatchMs, lastWatchMs, NOW_MS)).toBe(false);
  });

  it('treats a recent episode aired after the last watch as new', () => {
    expect(isNewEpisode(NOW_MS - 1, lastWatchMs, NOW_MS)).toBe(true);
  });
});
