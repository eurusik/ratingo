'use client';

import { useState, type ReactNode } from 'react';
import { User } from 'lucide-react';
import type { PersonPage } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { PERSON_ART_TARGET } from '@/shared/lib';
import {
  ArrivingArt,
  DETAILS_HERO_ART,
  DETAILS_HERO_TITLE,
  GLASS_BAR_PAGE_TITLE,
  Reveal,
  ReturningImage,
} from '@/shared/ui';
import type { PersonBio as Bio, PersonIdentity } from '../model/person-identity';
import { PersonBio } from './person-bio';
import { PersonIdentityLine } from './person-identity-line';
import {
  PERSON_HERO_ACTIONS_AREA,
  PERSON_HERO_BACK,
  PERSON_HERO_BIO_AREA,
  PERSON_HERO_PHOTO_AREA,
  PERSON_HERO_TITLE_AREA,
  PERSON_HERO_FRAME,
  PERSON_HERO_GRID,
  PERSON_HERO_GRID_WITH_PROGRESS,
  PERSON_HERO_PROGRESS_AREA,
} from './person-hero-layout';

function PersonPhoto({ profile }: { profile: PersonPage['profile'] }) {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <span {...PERSON_ART_TARGET} className={DETAILS_HERO_ART}>
      {profile ? (
        <ReturningImage
          src={profile.large}
          alt=""
          fill
          unoptimized
          loading="eager"
          fetchPriority="high"
          sizes={`${DESKTOP_MEDIA_QUERY} 240px, 120px`}
          className="object-cover object-[50%_20%]"
          onLoad={() => setIsLoaded(true)}
        />
      ) : (
        <span className="flex size-full items-center justify-center text-muted">
          <User aria-hidden className="size-8" />
        </span>
      )}
      <ArrivingArt fadesAfterArrival={isLoaded || !profile} />
    </span>
  );
}

interface PersonHeroProps {
  person: Pick<PersonPage, 'name' | 'profile'>;
  identity: PersonIdentity;
  bio?: Bio;
  back?: ReactNode;
  actions?: ReactNode;
  progress?: ReactNode;
}

export function PersonHero({ person, identity, bio, back, actions, progress }: PersonHeroProps) {
  return (
    <header data-person-block="hero" className={PERSON_HERO_FRAME}>
      {back ? <div className={PERSON_HERO_BACK}>{back}</div> : null}
      <div className={progress ? PERSON_HERO_GRID_WITH_PROGRESS : PERSON_HERO_GRID}>
        <div className={PERSON_HERO_PHOTO_AREA}>
          <PersonPhoto profile={person.profile} />
        </div>
        <Reveal className={PERSON_HERO_TITLE_AREA}>
          <h1 {...GLASS_BAR_PAGE_TITLE} className={DETAILS_HERO_TITLE}>
            {person.name}
          </h1>
          <PersonIdentityLine identity={identity} />
        </Reveal>
        {actions ? <Reveal className={PERSON_HERO_ACTIONS_AREA}>{actions}</Reveal> : null}
        {progress ? (
          <div data-person-block="progress" className={PERSON_HERO_PROGRESS_AREA}>
            {progress}
          </div>
        ) : null}
        {bio ? (
          <Reveal className={PERSON_HERO_BIO_AREA}>
            <PersonBio bio={bio} />
          </Reveal>
        ) : null}
      </div>
    </header>
  );
}
