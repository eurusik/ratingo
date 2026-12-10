import type { MovieDetails, ShowDetails } from '@/shared/api';
import { personLinkRel, type PersonLinkRel } from '@/entities/person';
import { personRoute, tmdbPosterUrl } from '@/shared/config';

type CreditsDto = NonNullable<MovieDetails['credits'] | ShowDetails['credits']>;
type CrewMember = CreditsDto['crew'][number];
type CreditPerson = Pick<CrewMember, 'personId' | 'slug'>;

export interface CreditName {
  id: string;
  name: string;
  href?: string;
  rel?: PersonLinkRel;
}

export interface CastMember extends CreditName {
  tmdbId?: number;
  character?: string;
  photoUrl?: string;
}

export interface Credits {
  cast: CastMember[];
  directors: CreditName[];
  writers: CreditName[];
  creators: CreditName[];
}

const CAST_LIMIT = 10;
const CREW_NAMES_LIMIT = 3;
const DIRECTOR_JOBS = new Set(['Director']);
const WRITER_JOBS = new Set(['Screenplay', 'Writer', 'Story', 'Novel']);
const CREATOR_JOBS = new Set(['Creator']);
const TMDB_PERSON_ID = /^tmdb:([1-9]\d*)$/;

export function parseTmdbPersonId(personId: string): number | null {
  const match = TMDB_PERSON_ID.exec(personId);
  if (!match) return null;
  const tmdbId = Number(match[1]);
  return Number.isSafeInteger(tmdbId) ? tmdbId : null;
}

function personHref({ personId, slug }: CreditPerson): string | undefined {
  const tmdbId = parseTmdbPersonId(personId);
  return tmdbId === null ? undefined : personRoute(tmdbId, slug ?? '');
}

function namesWithJob(crew: CrewMember[], jobs: Set<string>): CreditName[] {
  const people = new Map<string, CreditName>();
  for (const member of crew) {
    if (!jobs.has(member.job) || people.has(member.personId)) continue;
    people.set(member.personId, {
      id: member.personId,
      name: member.name,
      href: personHref(member),
      rel: personLinkRel(member.isStub),
    });
  }
  return [...people.values()].slice(0, CREW_NAMES_LIMIT);
}

export function warnAboutUnlinkedPeople(credits: Credits): void {
  const people = [credits.cast, credits.directors, credits.writers, credits.creators].flat();
  const personIds = [...new Set(people.filter((person) => !person.href).map(({ id }) => id))];
  if (personIds.length === 0) return;
  console.warn('Credits show people without a person page: their ids are not tmdb:<id>', {
    personIds,
  });
}

export function toCredits(credits: CreditsDto | null | undefined): Credits {
  const cast = [...(credits?.cast ?? [])]
    .sort((left, right) => left.order - right.order)
    .slice(0, CAST_LIMIT)
    .map((member) => ({
      id: member.personId,
      tmdbId: parseTmdbPersonId(member.personId) ?? undefined,
      name: member.name,
      href: personHref(member),
      rel: personLinkRel(member.isStub),
      character: member.character.trim() || undefined,
      photoUrl: tmdbPosterUrl(member.profilePath, 'w154'),
    }));
  const crew = credits?.crew ?? [];
  return {
    cast,
    directors: namesWithJob(crew, DIRECTOR_JOBS),
    writers: namesWithJob(crew, WRITER_JOBS),
    creators: namesWithJob(crew, CREATOR_JOBS),
  };
}

export function hasCredits(credits: Credits): boolean {
  return [credits.cast, credits.directors, credits.writers, credits.creators].some(
    (group) => group.length > 0,
  );
}
