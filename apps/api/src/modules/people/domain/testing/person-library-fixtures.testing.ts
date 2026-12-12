import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '../constants/credit-group';
import { type PersonLibraryCredit } from '../entities/person-library';
import { type UpcomingCreditCandidate } from '../entities/person-upcoming';

export function libraryCredit(overrides: Partial<PersonLibraryCredit> = {}): PersonLibraryCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId: 1,
    creditGroups: [CREDIT_GROUP.ACTING],
    releaseDate: '2020-01-01',
    episodeCount: null,
    character: null,
    billingOrder: null,
    voteCount: null,
    voteAverage: null,
    knownForRank: null,
    state: null,
    isEligible: true,
    catalogTitle: {
      mediaItemId: 'media-1',
      title: 'Title',
      slug: 'title',
      posterPath: null,
      releaseDate: '2020-01-01',
    },
    ...overrides,
  };
}

export function upcomingCandidate(
  overrides: Partial<UpcomingCreditCandidate> = {},
): UpcomingCreditCandidate {
  return {
    personTmdbId: 10,
    personName: 'Ann',
    personProfilePath: null,
    notifyGroups: null,
    mediaType: MediaType.MOVIE,
    titleTmdbId: 1,
    creditGroups: [CREDIT_GROUP.ACTING],
    character: null,
    title: 'Title',
    posterPath: null,
    releaseDate: '2027-01-01',
    popularity: null,
    catalogMedia: null,
    ...overrides,
  };
}
