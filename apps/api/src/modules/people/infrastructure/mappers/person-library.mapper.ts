import { type MediaType } from '@/common/enums/media-type.enum';
import { type CreditGroup } from '@/modules/people/domain/constants/credit-group';
import { type LibraryState } from '@/modules/people/domain/constants/person-library.constants';
import {
  type CatalogTitle,
  type PersonLibraryCredit,
} from '@/modules/people/domain/entities/person-library';
import { type UpcomingCreditCandidate } from '@/modules/people/domain/entities/person-upcoming';
import { utcDayOf } from '@/modules/people/domain/utils/utc-day';

export interface PersonLibraryCreditRow {
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: string[];
  releaseDate: string | null;
  episodeCount: number | null;
  character: string | null;
  billingOrder: number | null;
  voteCount: number | null;
  voteAverage: number | null;
  knownForRank: number | null;
  mediaItemId: string | null;
  mediaTitle: string | null;
  mediaSlug: string | null;
  mediaPosterPath: string | null;
  mediaReleaseDate: Date | null;
  isEligible: boolean;
  state: LibraryState | null;
}

export interface UpcomingCandidateRow {
  personTmdbId: number;
  personName: string;
  personProfilePath: string | null;
  notifyGroups: string[] | null;
  mediaType: MediaType;
  titleTmdbId: number;
  creditGroups: string[];
  character: string | null;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  popularity: number | null;
  mediaItemId: string | null;
  mediaSlug: string | null;
}

function toCatalogTitle(row: PersonLibraryCreditRow): CatalogTitle | null {
  if (row.mediaItemId === null || row.mediaTitle === null || row.mediaSlug === null) {
    return null;
  }
  return {
    mediaItemId: row.mediaItemId,
    title: row.mediaTitle,
    slug: row.mediaSlug,
    posterPath: row.mediaPosterPath,
    releaseDate: row.mediaReleaseDate === null ? null : utcDayOf(row.mediaReleaseDate),
  };
}

export function toLibraryCredit(row: PersonLibraryCreditRow): PersonLibraryCredit {
  return {
    mediaType: row.mediaType,
    titleTmdbId: row.titleTmdbId,
    creditGroups: row.creditGroups as CreditGroup[],
    releaseDate: row.releaseDate,
    episodeCount: row.episodeCount,
    character: row.character,
    billingOrder: row.billingOrder,
    voteCount: row.voteCount,
    voteAverage: row.voteAverage,
    knownForRank: row.knownForRank,
    state: row.state,
    isEligible: row.isEligible,
    catalogTitle: toCatalogTitle(row),
  };
}

export function toUpcomingCandidate(row: UpcomingCandidateRow): UpcomingCreditCandidate {
  return {
    personTmdbId: row.personTmdbId,
    personName: row.personName,
    personProfilePath: row.personProfilePath,
    notifyGroups: row.notifyGroups as CreditGroup[] | null,
    mediaType: row.mediaType,
    titleTmdbId: row.titleTmdbId,
    creditGroups: row.creditGroups as CreditGroup[],
    character: row.character,
    title: row.title,
    posterPath: row.posterPath,
    releaseDate: row.releaseDate,
    popularity: row.popularity,
    catalogMedia:
      row.mediaItemId !== null && row.mediaSlug !== null
        ? { id: row.mediaItemId, slug: row.mediaSlug }
        : null,
  };
}
