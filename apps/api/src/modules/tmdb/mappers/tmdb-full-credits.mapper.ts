import { MediaType } from '@/common/enums/media-type.enum';
import {
  type FullCastCredit,
  type FullCreditPerson,
  type FullCredits,
  type FullCrewCredit,
} from '@/modules/shared/contracts';

import {
  type TmdbAggregateCrewMember,
  type TmdbCastMember,
  type TmdbCreator,
  type TmdbCrewMember,
  type TmdbMediaResponse,
  type TmdbMovieResponse,
  type TmdbShowResponse,
} from '../types/tmdb-api.types';

const CREATOR_JOB = 'Creator';
const CREATOR_DEPARTMENT = 'Writing';
const UNBILLED_ORDER = Number.MAX_SAFE_INTEGER;
const NO_CREDITS: FullCredits = { cast: null, crew: null };

type CastRole = Pick<FullCastCredit, 'characters' | 'episodeCount'>;

interface TmdbCreditedPerson {
  id: number;
  name?: string;
  original_name?: string;
  profile_path: string | null;
}

export function extractFullCredits(data: TmdbMediaResponse, type: MediaType): FullCredits {
  if (type === MediaType.MOVIE) {
    const { credits } = data as TmdbMovieResponse;
    if (!credits) return NO_CREDITS;
    return {
      cast: nonEmptyOrNull(toFullCast(credits.cast ?? [], movieCastRole)),
      crew: nonEmptyOrNull(toFullMovieCrew(credits.crew ?? [])),
    };
  }

  const showData = data as TmdbShowResponse;
  const aggregate = showData.aggregate_credits;
  if (!aggregate) return NO_CREDITS;
  return {
    cast: nonEmptyOrNull(toFullCast(aggregate.cast ?? [], showCastRole)),
    crew: nonEmptyOrNull([
      ...toFullCreators(showData.created_by ?? []),
      ...toFullShowCrew((aggregate.crew ?? []) as TmdbAggregateCrewMember[]),
    ]),
  };
}

function toFullCast(
  rawCast: readonly TmdbCastMember[],
  roleOf: (member: TmdbCastMember) => CastRole,
): FullCastCredit[] {
  return [...rawCast]
    .sort((a, b) => (a.order ?? UNBILLED_ORDER) - (b.order ?? UNBILLED_ORDER))
    .flatMap((member) => {
      const person = toFullCreditPerson(member);
      if (!person) return [];
      return [{ ...person, ...roleOf(member), billingOrder: member.order ?? null }];
    });
}

function movieCastRole(member: TmdbCastMember): CastRole {
  return { characters: distinctNonEmpty([member.character]), episodeCount: null };
}

function showCastRole(member: TmdbCastMember): CastRole {
  const roles = [...(member.roles ?? [])].sort(
    (a, b) => (b.episode_count ?? 0) - (a.episode_count ?? 0),
  );
  return {
    characters: distinctNonEmpty(roles.map((role) => role.character)),
    episodeCount: member.total_episode_count ?? null,
  };
}

function toFullMovieCrew(rawCrew: readonly TmdbCrewMember[]): FullCrewCredit[] {
  return rawCrew.flatMap((member) => {
    const person = toFullCreditPerson(member);
    const job = trimmedOrNull(member.job);
    if (!person || !job) return [];
    return [{ ...person, department: member.department ?? null, job, episodeCount: null }];
  });
}

function toFullCreators(creators: readonly TmdbCreator[]): FullCrewCredit[] {
  return creators.flatMap((creator) => {
    const person = toFullCreditPerson(creator);
    if (!person) return [];
    return [{ ...person, department: CREATOR_DEPARTMENT, job: CREATOR_JOB, episodeCount: null }];
  });
}

function toFullShowCrew(rawCrew: readonly TmdbAggregateCrewMember[]): FullCrewCredit[] {
  return rawCrew.flatMap((member) => {
    const person = toFullCreditPerson(member);
    if (!person) return [];
    return (member.jobs ?? []).flatMap((credit) => {
      const job = trimmedOrNull(credit.job);
      if (!job) return [];
      return [
        {
          ...person,
          department: member.department ?? null,
          job,
          episodeCount: credit.episode_count ?? null,
        },
      ];
    });
  });
}

function toFullCreditPerson(member: TmdbCreditedPerson): FullCreditPerson | null {
  const name = trimmedOrNull(member.name);
  if (!Number.isInteger(member.id) || member.id <= 0 || !name) return null;
  return {
    personTmdbId: member.id,
    name,
    originalName: trimmedOrNull(member.original_name),
    profilePath: member.profile_path || null,
  };
}

function nonEmptyOrNull<T>(items: T[]): T[] | null {
  return items.length > 0 ? items : null;
}

function distinctNonEmpty(values: ReadonlyArray<string | undefined>): string[] {
  const trimmed = values.map(trimmedOrNull).filter((value): value is string => value !== null);
  return [...new Set(trimmed)];
}

function trimmedOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
