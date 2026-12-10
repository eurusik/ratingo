import { MediaType } from '@/common/enums/media-type.enum';

import { type PersonCreditViewRow } from '../queries/shared/person-credit-view.select';

import { toPerson, toPersonCreditView, toPersonGroupSummaries } from './person-read.mapper';

const TODAY = '2026-12-09';

const row = (overrides: Partial<PersonCreditViewRow> = {}): PersonCreditViewRow => ({
  mediaType: MediaType.MOVIE,
  titleTmdbId: 550,
  creditGroups: ['acting', 'bogus'],
  jobs: null,
  character: 'Tyler',
  title: 'Fight Club',
  originalTitle: null,
  posterPath: '/p.jpg',
  releaseDate: '1999-10-15',
  episodeCount: null,
  billingOrder: 1,
  genreIds: null,
  voteCount: 100,
  voteAverage: 8.4,
  popularity: 10,
  knownForRank: 1,
  isBaseline: true,
  mediaItemId: null,
  mediaSlug: null,
  titleStatus: null,
  ratingImdb: null,
  ratingRottenTomatoes: null,
  ratingoScore: null,
  qualityScore: null,
  popularityScore: null,
  watchersCount: null,
  totalWatchers: null,
  ...overrides,
});

describe('toPersonCreditView', () => {
  it('keeps only known credit groups and turns null arrays into empty ones', () => {
    const { credit } = toPersonCreditView(row(), TODAY);

    expect(credit.creditGroups).toEqual(['acting']);
    expect(credit.jobs).toEqual([]);
    expect(credit.genreIds).toEqual([]);
  });

  it('has no media and no status when the title is not linked', () => {
    const view = toPersonCreditView(row({ titleStatus: 'Released' }), TODAY);

    expect(view.media).toBeNull();
    expect(view.status).toBeNull();
  });

  it('links the catalog title with its stats and status', () => {
    const view = toPersonCreditView(
      row({
        mediaItemId: 'media-1',
        mediaSlug: 'fight-club',
        titleStatus: 'Released',
        ratingoScore: 91,
        watchersCount: 3,
        totalWatchers: 40,
      }),
      TODAY,
    );

    expect(view.status).toBe('Released');
    expect(view.media).toEqual({
      id: 'media-1',
      slug: 'fight-club',
      stats: {
        ratingoScore: 91,
        qualityScore: null,
        popularityScore: null,
        liveWatchers: 3,
        totalWatchers: 40,
        communityAverageRating: null,
        communityRatingCount: null,
      },
      externalRatings: { imdb: null, rottenTomatoes: null },
    });
  });

  it('exposes the external ratings of a linked title', () => {
    const view = toPersonCreditView(
      row({
        mediaItemId: 'media-1',
        mediaSlug: 'fight-club',
        ratingImdb: 8.8,
        ratingRottenTomatoes: 79,
      }),
      TODAY,
    );

    expect(view.media?.externalRatings).toEqual({ imdb: 8.8, rottenTomatoes: 79 });
  });

  it('never exposes an IMDb rating of 0', () => {
    const view = toPersonCreditView(
      row({ mediaItemId: 'media-1', mediaSlug: 'x', ratingImdb: 0, ratingRottenTomatoes: null }),
      TODAY,
    );

    expect(view.media?.externalRatings).toEqual({ imdb: null, rottenTomatoes: null });
  });

  it('keeps a linked title status null when the catalog has none', () => {
    const view = toPersonCreditView(
      row({ mediaItemId: 'media-1', mediaSlug: 'x', titleStatus: null }),
      TODAY,
    );

    expect(view.media).not.toBeNull();
    expect(view.status).toBeNull();
  });

  it('flags upcoming credits from the date and the baseline', () => {
    expect(toPersonCreditView(row({ releaseDate: '2027-01-01' }), TODAY).isUpcoming).toBe(true);
    expect(
      toPersonCreditView(row({ releaseDate: null, isBaseline: false }), TODAY).isUpcoming,
    ).toBe(true);
    expect(toPersonCreditView(row({ releaseDate: null, isBaseline: true }), TODAY).isUpcoming).toBe(
      false,
    );
  });
});

describe('toPersonGroupSummaries', () => {
  it('orders groups canonically and drops empty or unknown ones', () => {
    const result = toPersonGroupSummaries([
      { group: 'creator', total: 1, movies: 0, shows: 1, upcoming: 0 },
      { group: 'acting', total: 5, movies: 3, shows: 2, upcoming: 1 },
      { group: 'writing', total: 0, movies: 0, shows: 0, upcoming: 0 },
      { group: 'producing', total: 9, movies: 9, shows: 0, upcoming: 0 },
    ]);

    expect(result).toEqual([
      { group: 'acting', total: 5, movies: 3, shows: 2, upcoming: 1 },
      { group: 'creator', total: 1, movies: 0, shows: 1, upcoming: 0 },
    ]);
  });
});

describe('toPerson', () => {
  it('turns nullable collections into empty ones', () => {
    const person = toPerson({
      id: 'p1',
      tmdbId: 1,
      imdbId: null,
      name: 'A',
      alsoKnownAs: null,
      profilePath: null,
      knownForDepartment: null,
      biography: null,
      biographyLanguage: null,
      birthday: null,
      deathday: null,
      placeOfBirth: null,
      gender: null,
      popularity: null,
      isAdult: false,
      externalIds: null,
      detailsSyncedAt: null,
      creditsSyncedAt: null,
      baselineAt: null,
      tmdbGoneAt: null,
      syncFailCount: 0,
      syncRetryAt: null,
      syncVersion: 0,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });

    expect(person.alsoKnownAs).toEqual([]);
    expect(person.externalIds).toEqual({});
    expect(person).not.toHaveProperty('syncFailCount');
  });
});
