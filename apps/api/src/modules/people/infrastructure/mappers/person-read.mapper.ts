import { type people } from '@/database/schema';
import {
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '@/modules/people/domain/constants/credit-group';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { isUpcomingCredit } from '@/modules/people/domain/policies/upcoming-credit.policy';
import {
  type PersonCreditView,
  type PersonExternalRatings,
  type PersonGroupSummary,
} from '@/modules/people/domain/types/person-read.types';

import { type PersonCreditViewRow } from '../queries/shared/person-credit-view.select';

type PersonRow = typeof people.$inferSelect;

export interface PersonGroupRow {
  group: string;
  total: number;
  movies: number;
  shows: number;
  upcoming: number;
}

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

export function toPersonCreditView(row: PersonCreditViewRow, today: string): PersonCreditView {
  const credit = toPersonCredit(row);
  return {
    credit,
    media:
      row.mediaItemId !== null && row.mediaSlug !== null
        ? {
            id: row.mediaItemId,
            slug: row.mediaSlug,
            stats: {
              ratingoScore: row.ratingoScore,
              qualityScore: row.qualityScore,
              popularityScore: row.popularityScore,
              liveWatchers: row.watchersCount,
              totalWatchers: row.totalWatchers,
              communityAverageRating: null,
              communityRatingCount: null,
            },
            externalRatings: toExternalRatings(row),
          }
        : null,
    status: row.mediaItemId === null ? null : row.titleStatus,
    isUpcoming: isUpcomingCredit({ ...credit, catalogStatus: row.titleStatus }, today),
  };
}

export function toPersonGroupSummaries(rows: readonly PersonGroupRow[]): PersonGroupSummary[] {
  return CREDIT_GROUP_VALUES.flatMap((group) => {
    const row = rows.find((candidate) => candidate.group === group);
    return row === undefined || row.total === 0
      ? []
      : [
          {
            group,
            total: row.total,
            movies: row.movies,
            shows: row.shows,
            upcoming: row.upcoming,
          },
        ];
  });
}

function toExternalRatings(
  row: Pick<PersonCreditViewRow, 'ratingImdb' | 'ratingRottenTomatoes'>,
): PersonExternalRatings {
  return {
    imdb: row.ratingImdb !== null && row.ratingImdb > 0 ? row.ratingImdb : null,
    rottenTomatoes: row.ratingRottenTomatoes,
  };
}

function toPersonCredit(row: PersonCreditViewRow): PersonCredit {
  return {
    mediaType: row.mediaType,
    titleTmdbId: row.titleTmdbId,
    creditGroups: row.creditGroups.filter(isCreditGroup),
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

function isCreditGroup(value: string): value is CreditGroup {
  return (CREDIT_GROUP_VALUES as readonly string[]).includes(value);
}
