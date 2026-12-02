import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { movieCount, premiereCount, type CalendarDay, type CountKind } from './week-layout';

export interface DayCount {
  kind: CountKind;
  count: number;
}

export function dayCount(day: CalendarDay, kind: CountKind): DayCount {
  if (kind === 'premiere') return { kind, count: premiereCount(day) };
  const movies = movieCount(day);
  return day.episodes.length === 0 && movies > 0
    ? { kind: 'movie', count: movies }
    : { kind: 'show', count: day.episodes.length };
}

const COUNT_FORMS = {
  show: 'episodesCount',
  movie: 'moviesCount',
  premiere: 'premieresCount',
} as const satisfies Record<CountKind, keyof Dictionary['calendar']>;

export function dayCountLabel({ kind, count }: DayCount, dict: Dictionary, locale: Locale): string {
  return interpolate(pluralize(count, dict.calendar[COUNT_FORMS[kind]], locale), { count });
}
