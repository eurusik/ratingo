'use client';

import type { ReactNode } from 'react';
import { User } from 'lucide-react';
import type { PersonPage } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { DETAILS_HERO_ART, DETAILS_HERO_TITLE, ReturningImage } from '@/shared/ui';
import type { PersonBio as Bio, PersonIdentity } from '../model/person-identity';
import { PersonBio } from './person-bio';
import { PersonIdentityLine } from './person-identity-line';

export const PERSON_HERO_FRAME =
  'relative isolate -mt-(--page-top) pt-[calc(var(--safe-top)+4rem)] md:-mx-(--page-gutter) md:px-(--page-gutter) md:pt-[calc(var(--page-top)+1.5rem)]';

export const PERSON_HERO_ROW = 'flex flex-col md:flex-row md:flex-wrap md:items-start md:gap-10';

export const PERSON_HERO_GRID =
  "grid grid-cols-[120px_minmax(0,1fr)] items-end gap-x-4 gap-y-5 px-4 [grid-template-areas:'photo_title'_'actions_actions'_'bio_bio'] md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:flex-[999_1_35rem] md:items-start md:gap-x-8 md:gap-y-3.5 md:px-0 md:[grid-template-areas:'photo_title'_'photo_bio'_'photo_actions']";

export const PERSON_HERO_ASIDE = 'hidden md:flex md:max-w-80 md:flex-[1_1_17.5rem] md:flex-col';

function PersonPhoto({ profile }: { profile: PersonPage['profile'] }) {
  return (
    <span className={DETAILS_HERO_ART}>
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
        />
      ) : (
        <span className="flex size-full items-center justify-center text-muted">
          <User aria-hidden className="size-8" />
        </span>
      )}
    </span>
  );
}

interface PersonHeroProps {
  person: Pick<PersonPage, 'name' | 'profile'>;
  identity: PersonIdentity;
  bio?: Bio;
  glow?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
}

export function PersonHero({ person, identity, bio, glow, actions, aside }: PersonHeroProps) {
  return (
    <header className={PERSON_HERO_FRAME}>
      {glow}
      <div className={PERSON_HERO_ROW}>
        <div className={PERSON_HERO_GRID}>
          <div className="[grid-area:photo]">
            <PersonPhoto profile={person.profile} />
          </div>
          <div className="flex min-w-0 flex-col gap-2 pb-1 [grid-area:title] md:max-w-180 md:gap-3.5 md:pt-2 md:pb-0">
            <h1 className={DETAILS_HERO_TITLE}>{person.name}</h1>
            <PersonIdentityLine identity={identity} />
          </div>
          {actions ? (
            <div className="flex min-w-0 flex-col gap-5 [grid-area:actions] md:mt-1">{actions}</div>
          ) : null}
          {bio ? (
            <div className="mt-1 min-w-0 [grid-area:bio] md:mt-0">
              <PersonBio bio={bio} />
            </div>
          ) : null}
        </div>
        {aside ? <aside className={PERSON_HERO_ASIDE}>{aside}</aside> : null}
      </div>
    </header>
  );
}
