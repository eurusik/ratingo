'use client';

import { useTranslation } from '@/shared/i18n';
import { knownFacesLabel } from '../model/known-people-copy';
import type { KnownPeopleMap } from '../model/use-known-people';
import { useKnownPeopleScope } from './known-people-scope';

function knownCount(people: KnownPeopleMap, amongTmdbIds: readonly number[] | undefined): number {
  if (!amongTmdbIds) return [...people.values()].filter((person) => person.inCast).length;
  return amongTmdbIds.filter((tmdbId) => people.has(tmdbId)).length;
}

interface KnownFacesCountProps {
  amongTmdbIds?: readonly number[];
  className?: string;
}

export function KnownFacesCount({ amongTmdbIds, className }: KnownFacesCountProps) {
  const { dict, locale } = useTranslation();
  const count = knownCount(useKnownPeopleScope().people, amongTmdbIds);
  if (count === 0) return null;

  return (
    <span className={className}>
      {'· '}
      {knownFacesLabel(count, dict.knownPeople, locale)}
    </span>
  );
}
