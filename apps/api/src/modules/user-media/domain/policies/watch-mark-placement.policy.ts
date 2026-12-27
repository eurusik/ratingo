import { MediaType } from '@/common/enums/media-type.enum';

import {
  AT_ONCE_MIN_EPISODES,
  LONGEST_SITTING_MINUTES,
  MINUTES_PER_DAY,
} from '../constants/watch-stats.constants';
import { type WatchMark } from '../entities/watch-stats.entity';

export const MARK_PLACEMENT = {
  DAY: 'day',
  AT_ONCE: 'at_once',
  UNDATED: 'undated',
} as const;

export type MarkPlacement = (typeof MARK_PLACEMENT)[keyof typeof MARK_PLACEMENT];

export interface PlacedMark extends WatchMark {
  placement: MarkPlacement;
}

export function isMarkedAtOnce({ type, isDayOnly, count, minutes }: WatchMark): boolean {
  return (
    type === MediaType.SHOW &&
    !isDayOnly &&
    count >= AT_ONCE_MIN_EPISODES &&
    minutes > LONGEST_SITTING_MINUTES
  );
}

export function placeMarks(marks: readonly WatchMark[]): PlacedMark[] {
  const dated = marks.filter(({ isDateKnown }) => isDateKnown);
  const allMinutes = minutesByDay(dated);
  const ordinaryMinutes = minutesByDay(dated.filter((mark) => !isMarkedAtOnce(mark)));

  return marks.map((mark) => {
    const isAtOnce = isMarkedAtOnce(mark);
    const dayMinutes = (isAtOnce ? allMinutes : ordinaryMinutes).get(mark.day) ?? 0;
    if (!mark.isDateKnown || dayMinutes > MINUTES_PER_DAY) {
      return { ...mark, placement: MARK_PLACEMENT.UNDATED };
    }
    return { ...mark, placement: isAtOnce ? MARK_PLACEMENT.AT_ONCE : MARK_PLACEMENT.DAY };
  });
}

function minutesByDay(marks: readonly WatchMark[]): Map<string, number> {
  const byDay = new Map<string, number>();
  for (const { day, minutes } of marks) byDay.set(day, (byDay.get(day) ?? 0) + minutes);
  return byDay;
}
