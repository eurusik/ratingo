'use client';

import { useIsFollowingPerson } from '@/entities/person';
import type { PersonPage } from '@/shared/api';
import { isDeceased, personBio, personIdentity } from '../model/person-identity';
import { ComingUpRail } from './coming-up-rail';
import { FilmographySection } from './filmography-section';
import { KnownForRail } from './known-for-rail';
import { PersonFollow } from './person-follow';
import { PersonGlow } from './person-glow';
import { PersonHero } from './person-hero';
import { PersonTopBar } from './person-top-bar';
import { ProgressCard } from './progress-card';

interface PersonViewProps {
  initialPerson: PersonPage;
  today: string;
  loadedAt: number;
}

export function PersonView({ initialPerson: person, today, loadedAt }: PersonViewProps) {
  const deceased = isDeceased(person);
  const comingUp = deceased ? [] : person.comingUp;
  const isFollowing = useIsFollowingPerson(person.tmdbId);
  const progress = isFollowing ? (
    <ProgressCard tmdbId={person.tmdbId} mainGroup={person.defaultGroup} />
  ) : null;

  return (
    <article className="flex flex-col gap-7 pb-10 md:gap-10">
      <PersonTopBar tmdbId={person.tmdbId} slug={person.slug} name={person.name} />
      <PersonHero
        person={person}
        identity={personIdentity(person, today)}
        bio={personBio(person)}
        glow={<PersonGlow imageUrl={person.profile?.small} />}
        actions={
          deceased && !progress ? null : (
            <>
              {deceased ? null : <PersonFollow person={person} />}
              {progress ? <div className="md:hidden">{progress}</div> : null}
            </>
          )
        }
        aside={progress}
      />
      {comingUp.length > 0 ? <ComingUpRail credits={comingUp} /> : null}
      {person.knownFor.length > 0 ? <KnownForRail credits={person.knownFor} /> : null}
      {person.defaultGroup ? (
        <FilmographySection
          person={person}
          defaultGroup={person.defaultGroup}
          hidden={comingUp}
          loadedAt={loadedAt}
        />
      ) : null}
    </article>
  );
}
