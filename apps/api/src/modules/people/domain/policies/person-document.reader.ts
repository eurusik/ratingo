import { MediaType } from '@/common/enums/media-type.enum';

import { BIOGRAPHY_SOURCE_VALUES } from '../constants/biography.constants';
import { CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import { PERSON_DOCUMENT_SCHEMA_VERSION } from '../constants/person-document.constants';
import { type PersonCredit } from '../entities/person-credit';
import { type PersonDocument, type PersonDocumentProfile } from '../entities/person-document';

export function readPersonDocument(schemaVersion: number, body: unknown): PersonDocument | null {
  if (schemaVersion !== PERSON_DOCUMENT_SCHEMA_VERSION || !isRecord(body)) {
    return null;
  }
  const { profile, credits } = body;
  if (!isProfile(profile) || !Array.isArray(credits) || !credits.every(isCredit)) {
    return null;
  }
  return { profile, credits };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isProfile(value: unknown): value is PersonDocumentProfile {
  return (
    isRecord(value) &&
    isNullableString(value.biography) &&
    isNullableString(value.biographyLanguage) &&
    (value.biographySource === null ||
      (BIOGRAPHY_SOURCE_VALUES as readonly unknown[]).includes(value.biographySource)) &&
    isNullableString(value.biographySourceUrl) &&
    isStringArray(value.alsoKnownAs) &&
    isNullableString(value.knownForDepartment) &&
    isNullableString(value.birthday) &&
    isNullableString(value.deathday) &&
    isNullableString(value.placeOfBirth)
  );
}

function hasCreditIdentity(value: Record<string, unknown>): boolean {
  return (
    (value.mediaType === MediaType.MOVIE || value.mediaType === MediaType.SHOW) &&
    Number.isInteger(value.titleTmdbId) &&
    typeof value.title === 'string' &&
    isNullableString(value.originalTitle) &&
    isNullableString(value.posterPath) &&
    isNullableString(value.releaseDate) &&
    Array.isArray(value.genreIds) &&
    value.genreIds.every(isFiniteNumber)
  );
}

function hasCreditRole(value: Record<string, unknown>): boolean {
  return (
    Array.isArray(value.creditGroups) &&
    value.creditGroups.every((group) => CREDIT_GROUP_VALUES.includes(group as CreditGroup)) &&
    isStringArray(value.jobs) &&
    isNullableString(value.character) &&
    isNullableNumber(value.episodeCount) &&
    isNullableNumber(value.billingOrder)
  );
}

function hasCreditRanking(value: Record<string, unknown>): boolean {
  return (
    isNullableNumber(value.voteCount) &&
    isNullableNumber(value.voteAverage) &&
    isNullableNumber(value.popularity) &&
    isNullableNumber(value.knownForRank) &&
    typeof value.isBaseline === 'boolean'
  );
}

function isCredit(value: unknown): value is PersonCredit {
  return (
    isRecord(value) && hasCreditIdentity(value) && hasCreditRole(value) && hasCreditRanking(value)
  );
}
