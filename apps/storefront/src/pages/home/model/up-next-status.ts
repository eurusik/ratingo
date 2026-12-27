import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, type Dictionary } from '@/shared/i18n';
import { capitalizeFirst, daysFromToday } from '@/shared/lib';
import type { MarkOutcome, ShownCard } from './up-next-cards';

type StatusTone = 'new' | 'default' | 'done';

export interface CardStatus {
  tone: StatusTone;
  text: string;
}

function airedText(airDate: string, now: number, dict: Dictionary, locale: string): string {
  const days = daysFromToday(airDate, now);
  if (days >= 0) return dict.home.upNext.airedToday;
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');
  return capitalizeFirst(relative);
}

function doneText(outcome: MarkOutcome, season: number, dict: Dictionary): string | undefined {
  if (outcome === 'caughtUp') return dict.home.upNext.caughtUp;
  if (outcome === 'next') return undefined;
  return interpolate(dict.home.upNext.seasonDone, { season });
}

export function cardStatus(
  { item, state }: ShownCard,
  now: number,
  dict: Dictionary,
  locale: string,
): CardStatus {
  const outcome = state && 'outcome' in state ? state.outcome : undefined;
  const done = outcome && doneText(outcome, item.episode.season, dict);
  if (done) return { tone: 'done', text: done };
  if (item.isNew) return { tone: 'new', text: airedText(item.episode.airDate, now, dict, locale) };
  if (item.rewatch) {
    const { number } = item.rewatch;
    return { tone: 'default', text: interpolate(dict.details.viewings.number, { number }) };
  }
  const remaining = pluralize(item.remainingAired, dict.home.upNext.remaining, locale);
  return { tone: 'default', text: interpolate(remaining, { count: item.remainingAired }) };
}
