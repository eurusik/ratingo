import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, type Dictionary } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';

type KnownPeopleCopy = Dictionary['knownPeople'];

export function knownFacesLabel(count: number, copy: KnownPeopleCopy, locale: string): string {
  return interpolate(pluralize(count, copy.count, locale), {
    count: formatCompactCount(locale, count),
  });
}

export function inLibraryNote(titles: readonly string[], copy: KnownPeopleCopy): string {
  const quoted = titles.map((title) => interpolate(copy.quotedTitle, { title }));
  return interpolate(copy.inLibrary, { titles: quoted.join(', ') });
}
