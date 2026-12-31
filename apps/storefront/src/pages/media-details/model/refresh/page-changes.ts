import { formatCount, type Dictionary, type Locale } from '@/shared/i18n';
import { capitalizeFirst } from '@/shared/lib';
import type { PageSnapshot } from './page-snapshot';

const NAMED_CHANGES = 3;

const LIST_LOCALES: Record<Locale, string> = { uk: 'uk', en: 'en-GB' };

const WHOLE_PARTS = ['ratings', 'dates', 'names', 'overview', 'pictures', 'people'] as const;

type WholePart = (typeof WHOLE_PARTS)[number];

export interface PageChanges {
  newEpisodes: number;
  newTrailers: number;
  parts: WholePart[];
  hasEpisodeEdits: boolean;
}

export function changesBetween(before: PageSnapshot, after: PageSnapshot): PageChanges | null {
  if (JSON.stringify(before) === JSON.stringify(after)) return null;
  const newEpisodes = Math.max(0, after.episodeCount - before.episodeCount);
  return {
    newEpisodes,
    newTrailers: after.trailerKeys.filter((key) => !before.trailerKeys.includes(key)).length,
    parts: WHOLE_PARTS.filter((part) => before[part] !== after[part]),
    hasEpisodeEdits: newEpisodes === 0 && before.episodes !== after.episodes,
  };
}

export function summaryOf(
  { newEpisodes, newTrailers, parts, hasEpisodeEdits }: PageChanges,
  dict: Dictionary,
  locale: Locale,
): string | undefined {
  const copy = dict.refreshTitle.changes;
  const trailers =
    newTrailers > 1 ? formatCount(newTrailers, copy.newTrailers, locale) : copy.newTrailer;
  const named = [
    ...(newEpisodes > 0 ? [formatCount(newEpisodes, copy.newEpisodes, locale)] : []),
    ...(newTrailers > 0 ? [trailers] : []),
    ...(hasEpisodeEdits ? [copy.episodes] : []),
    ...parts.map((part) => copy[part]),
  ].slice(0, NAMED_CHANGES);
  if (named.length === 0) return undefined;
  const list = new Intl.ListFormat(LIST_LOCALES[locale], { type: 'conjunction' }).format(named);
  return capitalizeFirst(list, locale);
}
