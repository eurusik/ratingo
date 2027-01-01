import { DEFAULT_REGION } from '@/common/constants';
import { FALLBACK_REGION } from '@/common/constants/region.constants';
import { AGE_RATINGS, type AgeRating } from '@/modules/shared/contracts';

import { type TmdbMovieResponse, type TmdbShowResponse } from '../types/tmdb-api.types';

export interface Certifications {
  ageRating?: AgeRating | null;
  usCertification?: string | null;
}

const RELEASE_TYPE_THEATRICAL = 3;
const FOR_EVERYONE: AgeRating = '0+';
const FOR_EVERYONE_INDEXES: readonly string[] = ['ДА', 'ЗА'];

export function toAgeRating(certification: string | null | undefined): AgeRating | null {
  const index = (certification ?? '').trim().toUpperCase();
  if (FOR_EVERYONE_INDEXES.includes(index)) return FOR_EVERYONE;
  const age = index.replace(/\+$/, '');
  return AGE_RATINGS.find((rating) => rating === `${age}+`) ?? null;
}

export function movieCertifications({ release_dates }: TmdbMovieResponse): Certifications {
  if (!release_dates?.results) return {};
  const listOf = (country: string): string[] => {
    const releases = release_dates.results.find(({ iso_3166_1 }) => iso_3166_1 === country);
    const dates = releases?.release_dates ?? [];
    const inCinemas = dates.filter(({ type }) => type === RELEASE_TYPE_THEATRICAL);
    return [...inCinemas, ...dates].flatMap(({ certification }) => certification?.trim() || []);
  };
  return pickCertifications(listOf);
}

export function showCertifications({ content_ratings }: TmdbShowResponse): Certifications {
  if (!content_ratings?.results) return {};
  return pickCertifications((country) =>
    content_ratings.results
      .filter(({ iso_3166_1 }) => iso_3166_1 === country)
      .flatMap(({ rating }) => rating?.trim() || []),
  );
}

function pickCertifications(listOf: (country: string) => string[]): Certifications {
  return {
    ageRating: listOf(DEFAULT_REGION).map(toAgeRating).find(Boolean) ?? null,
    usCertification: listOf(FALLBACK_REGION).at(0) ?? null,
  };
}
