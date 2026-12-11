import { formatShortAirDate } from '@/entities/episode';
import type { MarkedToast } from '@/features/mark-episode';
import type { UpNextItem } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';
import { outcomeOf } from './up-next-cards';

function caughtUpMessage(item: UpNextItem, dict: Dictionary, locale: string): string {
  const copy = dict.home.upNext;
  const title = item.mediaSummary.title;
  if (!item.nextAirDate) return interpolate(copy.caughtUpToastNoDate, { title });
  const date = formatShortAirDate(locale, item.nextAirDate);
  return interpolate(copy.caughtUpToast, { title, date });
}

export function markedToastFor(
  item: UpNextItem,
  dict: Dictionary,
  locale: string,
): MarkedToast | undefined {
  const outcome = outcomeOf(item);
  if (outcome === 'next') return undefined;
  if (outcome === 'caughtUp') return { message: caughtUpMessage(item, dict, locale) };
  return {
    message: interpolate(dict.home.upNext.seasonDoneToast, {
      season: item.episode.season,
      title: item.mediaSummary.title,
    }),
  };
}
