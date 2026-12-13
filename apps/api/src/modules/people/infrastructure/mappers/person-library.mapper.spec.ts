import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { LIBRARY_STATE } from '@/modules/people/domain/constants/person-library.constants';

import { toLibraryCredit, toUpcomingCandidate } from './person-library.mapper';

const catalogRow = {
  mediaType: MediaType.SHOW,
  titleTmdbId: 5,
  creditGroups: ['acting'],
  releaseDate: '2024-05-18',
  episodeCount: 8,
  character: 'Ann',
  billingOrder: 1,
  voteCount: 120,
  voteAverage: 7.4,
  knownForRank: 2,
  mediaItemId: 'media-1',
  mediaTitle: 'Назва',
  mediaSlug: 'nazva',
  mediaPosterPath: '/p.jpg',
  mediaReleaseDate: new Date('2024-05-17T21:00:00.000Z'),
  isEligible: true,
  state: LIBRARY_STATE.CAUGHT_UP,
};

describe('toLibraryCredit', () => {
  it('maps a catalog row with the UTC release day', () => {
    expect(toLibraryCredit(catalogRow)).toEqual({
      mediaType: MediaType.SHOW,
      titleTmdbId: 5,
      creditGroups: [CREDIT_GROUP.ACTING],
      releaseDate: '2024-05-18',
      episodeCount: 8,
      character: 'Ann',
      billingOrder: 1,
      voteCount: 120,
      voteAverage: 7.4,
      knownForRank: 2,
      state: LIBRARY_STATE.CAUGHT_UP,
      isEligible: true,
      catalogTitle: {
        mediaItemId: 'media-1',
        title: 'Назва',
        slug: 'nazva',
        posterPath: '/p.jpg',
        releaseDate: '2024-05-17',
      },
    });
  });

  it('carries the catalog eligibility flag', () => {
    expect(toLibraryCredit({ ...catalogRow, isEligible: false }).isEligible).toBe(false);
  });

  it('maps a title outside the catalog to a null catalogTitle', () => {
    const credit = toLibraryCredit({
      ...catalogRow,
      mediaItemId: null,
      mediaTitle: null,
      mediaSlug: null,
      mediaPosterPath: null,
      mediaReleaseDate: null,
      state: null,
    });

    expect(credit.catalogTitle).toBeNull();
    expect(credit.state).toBeNull();
  });

  it('keeps an undated catalog title undated', () => {
    expect(
      toLibraryCredit({ ...catalogRow, mediaReleaseDate: null }).catalogTitle?.releaseDate,
    ).toBeNull();
  });
});

describe('toUpcomingCandidate', () => {
  it('links the catalog title and keeps the rest', () => {
    const candidate = toUpcomingCandidate({
      personTmdbId: 10,
      personName: 'Ann',
      personProfilePath: null,
      notifyGroups: ['directing'],
      mediaType: MediaType.MOVIE,
      titleTmdbId: 1,
      creditGroups: ['directing'],
      character: null,
      title: 'T',
      posterPath: null,
      releaseDate: null,
      popularity: null,
      mediaItemId: 'media-1',
      mediaSlug: 'slug',
    });

    expect(candidate).toMatchObject({
      catalogMedia: { id: 'media-1', slug: 'slug' },
      notifyGroups: [CREDIT_GROUP.DIRECTING],
      releaseDate: null,
    });
  });

  it.each([
    [null, 'slug'],
    ['media-1', null],
  ])('has no catalog media without the whole link (%s, %s)', (mediaItemId, mediaSlug) => {
    const candidate = toUpcomingCandidate({
      personTmdbId: 10,
      personName: 'Ann',
      personProfilePath: null,
      notifyGroups: null,
      mediaType: MediaType.MOVIE,
      titleTmdbId: 1,
      creditGroups: ['acting'],
      character: null,
      title: 'T',
      posterPath: null,
      releaseDate: null,
      popularity: null,
      mediaItemId,
      mediaSlug,
    });

    expect(candidate.catalogMedia).toBeNull();
  });
});
