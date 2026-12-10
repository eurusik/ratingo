'use client';

import type { PersonPage } from '@/shared/api';
import { isDeceased, personBio, personIdentity } from '../model/person-identity';
import { PersonFollow } from './person-follow';
import { PersonGlow } from './person-glow';
import { PersonHero } from './person-hero';
import { PersonTopBar } from './person-top-bar';

interface PersonViewProps {
  initialPerson: PersonPage;
  today: string;
}

export function PersonView({ initialPerson: person, today }: PersonViewProps) {
  return (
    <article className="flex flex-col gap-7 pb-10 md:gap-10">
      <PersonTopBar tmdbId={person.tmdbId} slug={person.slug} name={person.name} />
      <PersonHero
        person={person}
        identity={personIdentity(person, today)}
        bio={personBio(person)}
        glow={<PersonGlow imageUrl={person.profile?.small} />}
        actions={isDeceased(person) ? null : <PersonFollow person={person} />}
      />
    </article>
  );
}
