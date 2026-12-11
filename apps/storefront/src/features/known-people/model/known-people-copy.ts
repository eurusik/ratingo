import { interpolate, type Dictionary } from '@/shared/i18n';

type KnownPeopleCopy = Dictionary['knownPeople'];

export function inLibraryNote(titles: readonly string[], copy: KnownPeopleCopy): string {
  const quoted = titles.map((title) => interpolate(copy.quotedTitle, { title }));
  return interpolate(copy.inLibrary, { titles: quoted.join(', ') });
}
