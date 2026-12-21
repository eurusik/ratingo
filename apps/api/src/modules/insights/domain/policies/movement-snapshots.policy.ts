import { addUtcDays, startOfUtcDay } from '@/common/utils/date.util';
import { WATCHERS_SNAPSHOT_RETENTION } from '@/modules/shared/contracts';

import { MOVEMENT_SNAPSHOT_MAX_LAG_DAYS } from '../constants/movement-windows.constants';

export interface MovementTargets {
  now: Date;
  prev: Date;
  prev2: Date;
}

export interface SnapshotRange {
  from: Date;
  to: Date;
}

export interface WatchersPoint {
  snapshotDate: Date;
  totalWatchers: number;
}

export interface TitleWatchersPoint extends WatchersPoint {
  mediaItemId: string;
}

export interface MovementWatchers {
  tNow: number;
  tPrev: number;
  tPrev2: number;
}

export function movementTargetsOf(now: Date, windowDays: number): MovementTargets {
  const today = startOfUtcDay(now);
  return {
    now: today,
    prev: addUtcDays(today, -windowDays),
    prev2: addUtcDays(today, -windowDays * 2),
  };
}

export function snapshotRangesOf(targets: MovementTargets): SnapshotRange[] {
  return targetsOf(targets).map((target) => ({
    from: addUtcDays(target, -lagDaysOf(target, targets.now)),
    to: target,
  }));
}

export function watchersAtOrBefore(
  points: readonly WatchersPoint[],
  target: Date,
  lagDays: number,
): number | undefined {
  const earliest = addUtcDays(target, -lagDays).getTime();
  let picked: WatchersPoint | undefined;
  for (const point of points) {
    const time = point.snapshotDate.getTime();
    const inRange = time <= target.getTime() && time >= earliest;
    if (inRange && (picked === undefined || time > picked.snapshotDate.getTime())) {
      picked = point;
    }
  }
  return picked?.totalWatchers;
}

export function movementWatchersOf(
  points: readonly TitleWatchersPoint[],
  targets: MovementTargets,
): Map<string, MovementWatchers> {
  const at = (titlePoints: TitleWatchersPoint[], target: Date): number | undefined =>
    watchersAtOrBefore(titlePoints, target, lagDaysOf(target, targets.now));
  const watchers = new Map<string, MovementWatchers>();
  for (const [mediaItemId, titlePoints] of pointsByTitle(points)) {
    const tNow = at(titlePoints, targets.now);
    const tPrev = at(titlePoints, targets.prev);
    const tPrev2 = at(titlePoints, targets.prev2);
    if (tNow !== undefined && tPrev !== undefined && tPrev2 !== undefined) {
      watchers.set(mediaItemId, { tNow, tPrev, tPrev2 });
    }
  }
  return watchers;
}

function lagDaysOf(target: Date, today: Date): number {
  const dailyFrom = addUtcDays(today, -WATCHERS_SNAPSHOT_RETENTION.DAILY_RETENTION_DAYS);
  return target.getTime() < dailyFrom.getTime() ? MOVEMENT_SNAPSHOT_MAX_LAG_DAYS : 0;
}

function targetsOf({ now, prev, prev2 }: MovementTargets): Date[] {
  return [now, prev, prev2];
}

function pointsByTitle(points: readonly TitleWatchersPoint[]): Map<string, TitleWatchersPoint[]> {
  const grouped = new Map<string, TitleWatchersPoint[]>();
  for (const point of points) {
    const titlePoints = grouped.get(point.mediaItemId) ?? [];
    titlePoints.push(point);
    grouped.set(point.mediaItemId, titlePoints);
  }
  return grouped;
}
