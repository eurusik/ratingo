import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { MINUTES_PER_DAY } from '../constants/watch-stats.constants';
import { type WatchMark } from '../entities/watch-stats.entity';

import {
  isMarkedAtOnce,
  MARK_PLACEMENT,
  type MarkPlacement,
  placeMarks,
} from './watch-mark-placement.policy';
import { markOf, marksArb, total } from './watch-stats.testing';

const placementsOf = (...marks: WatchMark[]): MarkPlacement[] =>
  placeMarks(marks).map(({ placement }) => placement);

const SEASON = { count: 10, minutes: 500 };

describe('placing watch marks', () => {
  it('leaves a season marked with one tap out of the day', () => {
    expect(placementsOf(markOf(SEASON), markOf())).toEqual(['at_once', 'day']);
  });

  it('keeps an evening of episodes on its day', () => {
    expect(placementsOf(markOf({ count: 4, minutes: 240 }))).toEqual(['day']);
    expect(placementsOf(markOf({ count: 3, minutes: 270 }))).toEqual(['day']);
  });

  it('keeps episodes on their day when the source only knows the day', () => {
    expect(placementsOf(markOf({ ...SEASON, isDayOnly: true }))).toEqual(['day']);
  });

  it('takes only the seasons marked at once out of a day longer than 24 hours', () => {
    const seasons = [markOf({ count: 20, minutes: 900 }), markOf({ count: 20, minutes: 900 })];
    expect(placementsOf(...seasons, markOf())).toEqual(['undated', 'undated', 'day']);
  });

  it('takes the whole day out when ordinary marks alone are longer than 24 hours', () => {
    const movies = Array.from({ length: 15 }, (_, index) =>
      markOf({ mediaItemId: `movie-${index}`, type: MediaType.MOVIE, minutes: 120 }),
    );
    expect(new Set(placementsOf(...movies, markOf(SEASON)))).toEqual(new Set(['undated']));
    expect(placementsOf(...movies, markOf({ day: '2026-12-11' })).at(-1)).toBe('day');
  });

  it('never loses or adds a mark', () => {
    fc.assert(
      fc.property(marksArb, (marks) => {
        const placed = placeMarks(marks);
        expect(placed.map(({ placement: _, ...mark }) => mark)).toEqual(marks);
      }),
    );
  });

  it('never puts more than 24 hours into a day', () => {
    fc.assert(
      fc.property(marksArb, (marks) => {
        const placed = placeMarks(marks).filter(
          ({ placement }) => placement !== MARK_PLACEMENT.UNDATED,
        );
        for (const { day } of placed) {
          const minutes = total(placed.filter((mark) => mark.day === day).map((m) => m.minutes));
          expect(minutes).toBeLessThanOrEqual(MINUTES_PER_DAY);
        }
      }),
    );
  });

  it('puts a mark without a date nowhere and calls only big batches marked at once', () => {
    fc.assert(
      fc.property(marksArb, (marks) => {
        const placed = placeMarks(marks);
        const withPlacement = (placement: MarkPlacement): WatchMark[] =>
          placed.filter((mark) => mark.placement === placement);
        expect(
          [...withPlacement(MARK_PLACEMENT.DAY), ...withPlacement(MARK_PLACEMENT.AT_ONCE)].every(
            ({ isDateKnown }) => isDateKnown,
          ),
        ).toBe(true);
        expect(withPlacement(MARK_PLACEMENT.AT_ONCE).every(isMarkedAtOnce)).toBe(true);
        expect(withPlacement(MARK_PLACEMENT.DAY).some(isMarkedAtOnce)).toBe(false);
      }),
    );
  });
});
