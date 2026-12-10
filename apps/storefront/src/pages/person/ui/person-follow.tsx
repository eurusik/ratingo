'use client';

import type { FollowingState } from '@/entities/person';
import { FollowPersonButton } from '@/features/follow-person';
import type { PersonPage } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { PERSON_FOLLOW_BLOCK, PERSON_FOLLOW_HINT } from './person-hero-layout';

type FollowedPerson = Pick<PersonPage, 'tmdbId' | 'name' | 'profile' | 'groups' | 'defaultGroup'>;

interface PersonFollowProps {
  person: FollowedPerson;
  following: FollowingState;
}

export function PersonFollow({ person, following }: PersonFollowProps) {
  const { dict } = useTranslation();
  const isUnknown = following === 'unknown';

  return (
    <div className={PERSON_FOLLOW_BLOCK}>
      <FollowPersonButton
        person={{ tmdbId: person.tmdbId, name: person.name, profileUrl: person.profile?.thumb }}
        groups={person.groups}
        defaultGroup={person.defaultGroup}
        className="w-full md:w-auto md:px-5"
      />
      {following === 'following' ? null : (
        <p
          aria-hidden={isUnknown || undefined}
          className={`${PERSON_FOLLOW_HINT} ${isUnknown ? 'invisible' : ''}`}
        >
          {dict.followPerson.hint}
        </p>
      )}
    </div>
  );
}
