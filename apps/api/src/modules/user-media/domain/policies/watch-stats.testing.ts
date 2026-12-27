import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { type TitleRewatch, type WatchMark } from '../entities/watch-stats.entity';

import { daysInMonth } from './watch-period.policy';

export function markOf(overrides: Partial<WatchMark> = {}): WatchMark {
  return {
    mediaItemId: 'show',
    type: MediaType.SHOW,
    day: '2026-12-10',
    isDayOnly: false,
    isDateKnown: true,
    isRepeat: false,
    count: 1,
    minutes: 50,
    untimed: 0,
    ...overrides,
  };
}

export const monthKeyArb = fc
  .tuple(fc.integer({ min: 2023, max: 2026 }), fc.integer({ min: 1, max: 12 }))
  .map(([year, month]) => `${year}-${String(month).padStart(2, '0')}`);

export const dayArb = fc
  .tuple(monthKeyArb, fc.nat({ max: 30 }))
  .map(
    ([month, offset]) => `${month}-${String((offset % daysInMonth(month)) + 1).padStart(2, '0')}`,
  );

const titleIdArb = fc.nat({ max: 5 });

const movieMarkArb: fc.Arbitrary<WatchMark> = fc
  .record({
    title: titleIdArb,
    day: dayArb,
    isDayOnly: fc.boolean(),
    isDateKnown: fc.boolean(),
    isRepeat: fc.boolean(),
    minutes: fc.integer({ min: 0, max: 240 }),
  })
  .map(({ title, ...mark }) => ({
    ...mark,
    mediaItemId: `movie-${title}`,
    type: MediaType.MOVIE,
    count: 1,
    untimed: mark.minutes === 0 ? 1 : 0,
  }));

const episodeMarkArb: fc.Arbitrary<WatchMark> = fc
  .record({
    title: titleIdArb,
    day: dayArb,
    isDayOnly: fc.boolean(),
    isDateKnown: fc.boolean(),
    isRepeat: fc.boolean(),
    count: fc.integer({ min: 1, max: 60 }),
    runtime: fc.integer({ min: 0, max: 90 }),
  })
  .map(({ title, runtime, ...mark }) => ({
    ...mark,
    mediaItemId: `show-${title}`,
    type: MediaType.SHOW,
    minutes: mark.count * runtime,
    untimed: runtime === 0 ? mark.count : 0,
  }));

export const marksArb = fc.array(fc.oneof(movieMarkArb, episodeMarkArb), { maxLength: 60 });

export const rewatchesArb: fc.Arbitrary<TitleRewatch[]> = fc.array(
  fc.record({
    mediaItemId: titleIdArb.map((title) => `show-${title}`),
    day: dayArb,
    isDateKnown: fc.boolean(),
  }),
  { maxLength: 20 },
);

export const total = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0);
