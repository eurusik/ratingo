'use client';

import { useIsFollowingPerson } from '@/entities/person';
import { FollowPersonButton } from '@/features/follow-person';
import type { PersonPage } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

type FollowedPerson = Pick<PersonPage, 'tmdbId' | 'name' | 'profile' | 'groups' | 'defaultGroup'>;

export function PersonFollow({ person }: { person: FollowedPerson }) {
  const { dict } = useTranslation();
  const isFollowing = useIsFollowingPerson(person.tmdbId);

  return (
    <div className="flex flex-col gap-2 md:items-start">
      <FollowPersonButton
        person={{ tmdbId: person.tmdbId, name: person.name, profileUrl: person.profile?.thumb }}
        groups={person.groups}
        defaultGroup={person.defaultGroup}
        className="w-full md:w-auto md:px-5"
      />
      {isFollowing ? null : (
        <p className="text-center text-[13px] text-muted md:text-start">{dict.followPerson.hint}</p>
      )}
    </div>
  );
}
