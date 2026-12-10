'use client';

import { useTranslation } from '@/shared/i18n';
import { inLibraryNote } from '../model/known-people-copy';
import { useKnownPeopleScope } from './known-people-scope';

export function KnownPersonNote({ tmdbId }: { tmdbId: number }) {
  const { dict } = useTranslation();
  const person = useKnownPeopleScope().people.get(tmdbId);
  if (!person) return null;

  const note = inLibraryNote(
    person.titles.map((title) => title.title),
    dict.knownPeople,
  );
  return <span className="sr-only">. {note}</span>;
}
