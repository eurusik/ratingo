const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const WEEK_DAYS = 7;

export type NotificationGroup = 'today' | 'week' | 'earlier';

function startOfDay(at: number): number {
  const day = new Date(at);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
}

export function notificationGroup(createdAt: string, now: number): NotificationGroup {
  const created = Date.parse(createdAt);
  const today = startOfDay(now);
  if (created >= today) return 'today';
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - (WEEK_DAYS - 1));
  if (created >= weekStart.getTime()) return 'week';
  return 'earlier';
}

export interface Grouped<T> {
  group: NotificationGroup;
  items: T[];
}

export function groupByAge<T extends { createdAt: string }>(
  items: readonly T[],
  now: number,
): Grouped<T>[] {
  const groups = new Map<NotificationGroup, T[]>();
  for (const item of items) {
    const group = notificationGroup(item.createdAt, now);
    const members = groups.get(group);
    if (members) members.push(item);
    else groups.set(group, [item]);
  }
  return (['today', 'week', 'earlier'] as const)
    .filter((group) => groups.has(group))
    .map((group) => ({ group, items: groups.get(group) ?? [] }));
}

export function notificationTime(createdAt: string, now: number, locale: string): string {
  const created = Date.parse(createdAt);
  const group = notificationGroup(createdAt, now);
  if (group === 'today') {
    const age = Math.max(0, now - created);
    const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    return age < HOUR_MS
      ? format.format(-Math.max(1, Math.floor(age / MINUTE_MS)), 'minute')
      : format.format(-Math.round(age / HOUR_MS), 'hour');
  }
  if (group === 'week') {
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(created);
  }
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(created);
}
