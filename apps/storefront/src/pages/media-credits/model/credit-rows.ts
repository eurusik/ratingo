import type { CastPerson, CrewPerson } from '@/shared/api';
import {
  characterRoles,
  personLinkRel,
  type CharacterRole,
  type PersonLinkRel,
} from '@/entities/person';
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
  role?: CharacterRole;
  roleSearchText?: string;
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

function castRoles(roles: string[]): Pick<CreditRow, 'role' | 'roleSearchText'> {
  const [role] = roles;
  if (!role) return {};
  return { role: { role, moreCount: roles.length - 1 }, roleSearchText: roles.join(' / ') };
}

export function castRow(
  person: CastPerson,
  { withEpisodes }: { withEpisodes: boolean },
): CreditRow {
  return {
    ...personRow(person),
    ...castRoles(characterRoles(person.character)),
    episodeCount: withEpisodes ? (person.episodeCount ?? undefined) : undefined,
  };
}

export function crewRow(person: CrewPerson, labels: CreditLabels): CreditRow {
  const jobs = joinJobLabels(
    person.jobs.map((job) => job.code),
    labels,
  );
  return {
    ...personRow(person),
    role: jobs ? { role: jobs, moreCount: 0 } : undefined,
    roleSearchText: jobs || undefined,
  };
}
