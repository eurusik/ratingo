'use client';

import { useMemo } from 'react';
import { useFollowingState } from '@/entities/person';
import type { PersonPage } from '@/shared/api';
import { GrowingSlot, Reveal } from '@/shared/ui';
import { filmographyGroups } from '../model/filmography-groups';
import { isDeceased, personBio, personIdentity } from '../model/person-identity';
import { usePersonPage } from '../model/use-person-page';
import { useTrackProgressView } from '../model/track-progress';
import { usePersonProgress, type ProgressSlot } from '../model/use-person-progress';
import { ComingUpRail } from './coming-up-rail';
import { FilmographySection } from './filmography-section';
import { KnownForRail } from './known-for-rail';
import { MissingTitleDialog } from './missing-title-dialog';
import { PersonFollow } from './person-follow';
import { PersonGlow } from './person-glow';
import { PersonHero } from './person-hero';
import { PersonBackLink, PersonTopBar } from './person-top-bar';
import { ProgressCard, ProgressCardSkeleton } from './progress-card';
import { StubFilmography } from './stub-filmography';

const NOTHING_COMING_UP: PersonPage['comingUp'] = [];

function progressSlotView(slot: ProgressSlot) {
  if (slot.kind === 'hidden') return null;
  if (slot.kind !== 'ready') {
    return (
      <GrowingSlot isOpen={slot.kind === 'loading'}>
        <ProgressCardSkeleton />
      </GrowingSlot>
    );
  }
  return (
    <Reveal>
      <ProgressCard summary={slot.summary} />
    </Reveal>
  );
}

interface PersonViewProps {
  initialPerson: PersonPage;
  today: string;
  loadedAt: number;
}

export function PersonView({ initialPerson, today, loadedAt }: PersonViewProps) {
  const {
    person,
    stub,
    retryStub,
    loadedAt: personLoadedAt,
  } = usePersonPage(initialPerson, loadedAt);
  const deceased = isDeceased(person);
  const comingUp = deceased ? NOTHING_COMING_UP : person.comingUp;
  const groups = useMemo(
    () => filmographyGroups(person.groups, person.defaultGroup, comingUp),
    [person.groups, person.defaultGroup, comingUp],
  );
  const startGroup = groups[0]?.group;
  const following = useFollowingState(person.tmdbId);
  const isFollowing = following === 'following';
  const progress = usePersonProgress(person, comingUp);
  useTrackProgressView(person.tmdbId, progress);

  return (
    <article className="relative isolate flex flex-col gap-7 pb-10 md:gap-10">
      <PersonGlow imageUrl={person.profile?.small} />
      <PersonTopBar tmdbId={person.tmdbId} slug={person.slug} name={person.name} />
      <PersonHero
        person={person}
        identity={personIdentity(person, today)}
        bio={personBio(person)}
        back={<PersonBackLink />}
        actions={
          deceased && !isFollowing ? null : <PersonFollow person={person} following={following} />
        }
        progress={progressSlotView(progress)}
      />
      <Reveal className="flex flex-col gap-7 md:gap-10">
        {stub === 'complete' ? (
          <MissingTitleDialog>
            {comingUp.length > 0 ? <ComingUpRail credits={comingUp} /> : null}
            {person.knownFor.length > 0 ? <KnownForRail credits={person.knownFor} /> : null}
            {startGroup ? (
              <FilmographySection
                person={person}
                groups={groups}
                startGroup={startGroup}
                hidden={comingUp}
                loadedAt={personLoadedAt}
              />
            ) : null}
          </MissingTitleDialog>
        ) : (
          <StubFilmography status={stub} onRetry={retryStub} />
        )}
      </Reveal>
    </article>
  );
}
