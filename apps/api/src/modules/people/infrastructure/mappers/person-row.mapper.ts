import type * as schema from '@/database/schema';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';

import { biographySourceOf } from './biography-source.mapper';

type PersonRow = typeof schema.people.$inferSelect;
type PersonCreditRow = typeof schema.personCredits.$inferSelect;
type PersonCreditInsert = typeof schema.personCredits.$inferInsert;

export function toPerson(row: PersonRow): Person {
  return {
    id: row.id,
    tmdbId: row.tmdbId,
    imdbId: row.imdbId,
    name: row.name,
    alsoKnownAs: row.alsoKnownAs ?? [],
    profilePath: row.profilePath,
    knownForDepartment: row.knownForDepartment,
    biography: row.biography,
    biographyLanguage: row.biographyLanguage,
    biographySource: biographySourceOf(row.biographySource),
    biographySourceUrl: row.biographySourceUrl,
    birthday: row.birthday,
    deathday: row.deathday,
    placeOfBirth: row.placeOfBirth,
    gender: row.gender,
    popularity: row.popularity,
    isAdult: row.isAdult,
    externalIds: row.externalIds ?? {},
    detailsSyncedAt: row.detailsSyncedAt,
    creditsSyncedAt: row.creditsSyncedAt,
    baselineAt: row.baselineAt,
    tmdbGoneAt: row.tmdbGoneAt,
    syncRetryAt: row.syncRetryAt,
  };
}

export function toPersonCredit(row: PersonCreditRow): PersonCredit {
  return {
    mediaType: row.mediaType,
    titleTmdbId: row.titleTmdbId,
    creditGroups: row.creditGroups as CreditGroup[],
    jobs: row.jobs ?? [],
    character: row.character,
    title: row.title,
    originalTitle: row.originalTitle,
    posterPath: row.posterPath,
    releaseDate: row.releaseDate,
    episodeCount: row.episodeCount,
    billingOrder: row.billingOrder,
    genreIds: row.genreIds ?? [],
    voteCount: row.voteCount,
    voteAverage: row.voteAverage,
    popularity: row.popularity,
    knownForRank: row.knownForRank,
    isBaseline: row.isBaseline,
  };
}

export function toPersonCreditValues(
  personId: string,
  credit: PersonCredit,
): Omit<PersonCreditInsert, 'id' | 'firstSeenAt'> {
  return {
    personId,
    mediaType: credit.mediaType,
    titleTmdbId: credit.titleTmdbId,
    creditGroups: credit.creditGroups,
    jobs: credit.jobs,
    character: credit.character,
    title: credit.title,
    originalTitle: credit.originalTitle,
    posterPath: credit.posterPath,
    releaseDate: credit.releaseDate,
    episodeCount: credit.episodeCount,
    billingOrder: credit.billingOrder,
    genreIds: credit.genreIds,
    voteCount: credit.voteCount,
    voteAverage: credit.voteAverage,
    popularity: credit.popularity,
    knownForRank: credit.knownForRank,
    isBaseline: credit.isBaseline,
  };
}
