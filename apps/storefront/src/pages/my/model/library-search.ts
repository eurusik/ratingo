import { interpolate, type Dictionary } from '@/shared/i18n';
import type { LibraryTitle } from './library-title';

function relevanceOf(title: LibraryTitle): number {
  return title.searchRelevance ?? Number.NEGATIVE_INFINITY;
}

export function byRelevance<T>(items: readonly T[], titleOf: (item: T) => LibraryTitle): T[] {
  return items
    .map((item, index) => ({ item, index, relevance: relevanceOf(titleOf(item)) }))
    .sort((left, right) => right.relevance - left.relevance || left.index - right.index)
    .map(({ item }) => item);
}

export function alsoKnownAsNote(title: LibraryTitle, dict: Dictionary): string | undefined {
  return title.alsoKnownAs
    ? interpolate(dict.search.alsoKnownAs, { title: title.alsoKnownAs })
    : undefined;
}
