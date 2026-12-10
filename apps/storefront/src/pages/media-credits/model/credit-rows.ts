import type { CastPerson, CrewPerson } from '@/shared/api';
import { personLinkRel, type PersonLinkRel } from '@/entities/person';
import { personRoute, tmdbPosterUrl } from '@/shared/config';
import { joinJobLabels, type CreditLabels } from './credit-labels';

export interface CreditRow {
  key: string;
  tmdbId: number;
  href: string;
  rel?: PersonLinkRel;
  name: string;
  originalName?: string;
  photoUrl?: string;
  role?: string;
  episodeCount?: number;
}

type CreditPerson = Pick<
  CastPerson,
  'tmdbId' | 'slug' | 'name' | 'originalName' | 'profilePath' | 'isStub'
>;

function personRow(person: CreditPerson): CreditRow {
  return {
    key: String(person.tmdbId),
    tmdbId: person.tmdbId,
    href: personRoute(person.tmdbId, person.slug),
    rel: personLinkRel(person.isStub),
    name: person.name,
    originalName:
      person.originalName && person.originalName !== person.name ? person.originalName : undefined,
    photoUrl: tmdbPosterUrl(person.profilePath, 'w154'),
  };
}

export function castRow(
  person: CastPerson,
  { withEpisodes }: { withEpisodes: boolean },
): CreditRow {
  return {
    ...personRow(person),
    role: person.character?.trim() || undefined,
    episodeCount: withEpisodes ? (person.episodeCount ?? undefined) : undefined,
  };
}

export function crewRow(person: CrewPerson, labels: CreditLabels): CreditRow {
  return {
    ...personRow(person),
    role:
      joinJobLabels(
        person.jobs.map((job) => job.code),
        labels,
      ) || undefined,
  };
}
