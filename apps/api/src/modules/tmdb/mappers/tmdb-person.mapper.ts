import { MediaType } from '@/common/enums/media-type.enum';
import {
  PERSON_CREDIT_TYPE,
  type NormalizedPerson,
  type NormalizedPersonCredit,
} from '@/modules/shared/contracts';

import type {
  TmdbPersonCastCredit,
  TmdbPersonCreditBase,
  TmdbPersonCrewCredit,
  TmdbPersonExternalIds,
  TmdbPersonResponse,
  TmdbPersonTranslation,
} from '../types/tmdb-person.types';

const BIOGRAPHY_LANGUAGE = {
  UKRAINIAN: 'uk',
  ENGLISH: 'en',
} as const;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const GENDER_NOT_SET = 0;
const ISO_DATE_LENGTH = 10;

const EXTERNAL_ID_FIELDS = {
  imdb: 'imdb_id',
  instagram: 'instagram_id',
  twitter: 'twitter_id',
  facebook: 'facebook_id',
  wikidata: 'wikidata_id',
  tiktok: 'tiktok_id',
  youtube: 'youtube_id',
} as const satisfies Record<string, keyof TmdbPersonExternalIds>;

const MEDIA_TYPE_BY_TMDB_TYPE: Record<string, MediaType | undefined> = {
  movie: MediaType.MOVIE,
  tv: MediaType.SHOW,
};

interface ResolvedBiography {
  biography: string | null;
  biographyLanguage: string | null;
}

function nonEmptyText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isoDate(value: unknown): string | null {
  const text = nonEmptyText(value);
  if (text === null || !ISO_DATE_PATTERN.test(text)) return null;
  const parsed = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, ISO_DATE_LENGTH) !== text
    ? null
    : text;
}

function translatedBiography(
  translations: readonly TmdbPersonTranslation[],
  language: string,
): string | null {
  for (const translation of translations) {
    if (translation.iso_639_1 !== language) continue;
    const biography = nonEmptyText(translation.data?.biography);
    if (biography !== null) return biography;
  }
  return null;
}

function resolveBiography(data: TmdbPersonResponse): ResolvedBiography {
  const translations = data.translations?.translations ?? [];
  const localized = nonEmptyText(data.biography);
  const english = translatedBiography(translations, BIOGRAPHY_LANGUAGE.ENGLISH);
  const ukrainianTranslation = translatedBiography(translations, BIOGRAPHY_LANGUAGE.UKRAINIAN);

  const ukrainian = ukrainianTranslation ?? (localized !== english ? localized : null);
  if (ukrainian !== null) {
    return { biography: ukrainian, biographyLanguage: BIOGRAPHY_LANGUAGE.UKRAINIAN };
  }
  if (english !== null) {
    return { biography: english, biographyLanguage: BIOGRAPHY_LANGUAGE.ENGLISH };
  }
  return { biography: null, biographyLanguage: null };
}

function mapExternalIds(
  data: TmdbPersonResponse,
  imdbId: string | null,
): NormalizedPerson['externalIds'] {
  const source = data.external_ids ?? {};
  const externalIds: Record<string, string> = {};
  for (const [key, field] of Object.entries(EXTERNAL_ID_FIELDS)) {
    const value = nonEmptyText(source[field]);
    if (value !== null) externalIds[key] = value;
  }
  if (imdbId !== null) externalIds.imdb = imdbId;
  return externalIds;
}

function releaseDateOf(credit: TmdbPersonCreditBase): string | null {
  return nonEmptyText(credit.release_date) ?? nonEmptyText(credit.first_air_date);
}

type CreditRole = Pick<
  NormalizedPersonCredit,
  'creditType' | 'department' | 'job' | 'character' | 'order'
>;

function castRole(credit: TmdbPersonCastCredit): CreditRole {
  return {
    creditType: PERSON_CREDIT_TYPE.CAST,
    department: null,
    job: null,
    character: nonEmptyText(credit.character),
    order: finiteNumber(credit.order),
  };
}

function crewRole(credit: TmdbPersonCrewCredit): CreditRole {
  return {
    creditType: PERSON_CREDIT_TYPE.CREW,
    department: nonEmptyText(credit.department),
    job: nonEmptyText(credit.job),
    character: null,
    order: null,
  };
}

function mapCredit(credit: TmdbPersonCreditBase, role: CreditRole): NormalizedPersonCredit | null {
  const mediaType = MEDIA_TYPE_BY_TMDB_TYPE[credit.media_type];
  const titleTmdbId = finiteNumber(credit.id);
  if (mediaType === undefined || titleTmdbId === null) return null;

  const originalTitle = nonEmptyText(credit.original_title ?? credit.original_name);

  return {
    ...role,
    mediaType,
    titleTmdbId,
    episodeCount: finiteNumber(credit.episode_count),
    title: nonEmptyText(credit.title ?? credit.name) ?? originalTitle ?? '',
    originalTitle,
    posterPath: nonEmptyText(credit.poster_path),
    releaseDate: isoDate(releaseDateOf(credit)),
    genreIds: (credit.genre_ids ?? []).filter((id) => finiteNumber(id) !== null),
    voteCount: finiteNumber(credit.vote_count),
    voteAverage: finiteNumber(credit.vote_average),
    popularity: finiteNumber(credit.popularity),
    isAdult: credit.adult === true,
  };
}

export class TmdbPersonMapper {
  static toNormalizedPerson(data: TmdbPersonResponse): NormalizedPerson {
    const alsoKnownAs = (data.also_known_as ?? [])
      .map((alias) => nonEmptyText(alias))
      .filter((alias): alias is string => alias !== null);
    const imdbId = nonEmptyText(data.imdb_id) ?? nonEmptyText(data.external_ids?.imdb_id);
    const gender = finiteNumber(data.gender);
    const combined = data.combined_credits;

    const credits = [
      ...(combined?.cast ?? []).map((credit) => mapCredit(credit, castRole(credit))),
      ...(combined?.crew ?? []).map((credit) => mapCredit(credit, crewRole(credit))),
    ].filter((credit): credit is NormalizedPersonCredit => credit !== null);

    return {
      tmdbId: data.id,
      imdbId,
      name: nonEmptyText(data.name) ?? alsoKnownAs.at(0) ?? `TMDB #${data.id}`,
      alsoKnownAs,
      profilePath: nonEmptyText(data.profile_path),
      knownForDepartment: nonEmptyText(data.known_for_department),
      ...resolveBiography(data),
      birthday: isoDate(data.birthday),
      deathday: isoDate(data.deathday),
      placeOfBirth: nonEmptyText(data.place_of_birth),
      gender: gender === GENDER_NOT_SET ? null : gender,
      popularity: finiteNumber(data.popularity),
      isAdult: data.adult === true,
      externalIds: mapExternalIds(data, imdbId),
      credits,
    };
  }
}
