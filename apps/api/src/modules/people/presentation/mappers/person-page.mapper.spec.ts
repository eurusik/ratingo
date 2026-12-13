import { MediaType } from '@/common/enums/media-type.enum';

import { BIOGRAPHY_SOURCE } from '@/modules/people/domain/constants/biography.constants';
import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PersonCreditsQueryDto } from '../dto/person-credits-query.dto';
import { type Person } from '@/modules/people/domain/entities/person';
import { type PersonCreditView } from '@/modules/people/domain/types/person-read.types';

import {
  toPersonCreditDto,
  toPersonCreditsRequest,
  toPersonCreditsResponseDto,
  toPersonPageResponseDto,
  toPersonProfileDto,
} from './person-page.mapper';

const ARTICLE_URL = 'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81';

const person: Person = {
  id: 'p1',
  tmdbId: 287,
  imdbId: 'nm0000093',
  name: 'Brad Pitt',
  alsoKnownAs: [],
  profilePath: '/face.jpg',
  knownForDepartment: 'Acting',
  biography: 'Bio',
  biographyLanguage: 'en',
  biographySource: 'tmdb',
  biographySourceUrl: null,
  birthday: '1963-12-18',
  deathday: null,
  placeOfBirth: 'Oklahoma',
  gender: 2,
  popularity: 12,
  isAdult: false,
  externalIds: {},
  detailsSyncedAt: null,
  creditsSyncedAt: null,
  baselineAt: null,
  tmdbGoneAt: null,
  syncRetryAt: null,
};

const creditView: PersonCreditView = {
  credit: {
    mediaType: MediaType.MOVIE,
    titleTmdbId: 550,
    creditGroups: [CREDIT_GROUP.ACTING],
    jobs: [],
    character: 'Tyler',
    title: 'Fight Club',
    originalTitle: 'Fight Club',
    posterPath: '/poster.jpg',
    releaseDate: '1999-10-15',
    episodeCount: null,
    billingOrder: 1,
    genreIds: [18],
    voteCount: 100,
    voteAverage: 8.4,
    popularity: 10,
    knownForRank: 1,
    isBaseline: true,
  },
  media: null,
  status: null,
  isUpcoming: false,
};

describe('person page mapper', () => {
  it('maps a credit to the public shape without internal fields', () => {
    const dto = toPersonCreditDto(creditView);

    expect(dto).toMatchObject({
      mediaType: 'movie',
      tmdbId: 550,
      title: 'Fight Club',
      releaseDate: '1999-10-15',
      isUpcoming: false,
      media: null,
      status: null,
    });
    expect(dto.poster?.small).toContain('/w342/poster.jpg');
    expect(dto).not.toHaveProperty('knownForRank');
    expect(dto).not.toHaveProperty('isBaseline');
    expect(dto).not.toHaveProperty('billingOrder');
  });

  it('lists the roles of a guest TV part, never the creator role', () => {
    const dto = toPersonCreditDto({
      ...creditView,
      credit: {
        ...creditView.credit,
        mediaType: MediaType.SHOW,
        creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.CREATOR],
        episodeCount: 1,
      },
    });

    expect(dto.episodicGroups).toEqual([CREDIT_GROUP.ACTING]);
    expect(toPersonCreditDto(creditView).episodicGroups).toEqual([]);
  });

  it('never marks an upcoming show as a guest part, since TMDB lists one episode before it airs', () => {
    const dto = toPersonCreditDto({
      ...creditView,
      isUpcoming: true,
      credit: { ...creditView.credit, mediaType: MediaType.SHOW, episodeCount: 1 },
    });

    expect(dto.episodicGroups).toEqual([]);
  });

  it('derives the slug from the name and builds the profile image', () => {
    const dto = toPersonProfileDto(person);

    expect(dto.slug).toBe('brad-pitt');
    expect(dto.profile?.small).toContain('/w185/face.jpg');
    expect(dto).not.toHaveProperty('id');
    expect(dto).not.toHaveProperty('imdbId');
  });

  it('uses the shared person fallback when nothing is left of the name', () => {
    expect(toPersonProfileDto({ ...person, name: '成龙' }).slug).toBe('person');
  });

  it('hides a biography language that has no biography', () => {
    expect(
      toPersonProfileDto({
        ...person,
        biography: null,
        biographyLanguage: 'en',
        biographySource: BIOGRAPHY_SOURCE.TMDB,
      }),
    ).toMatchObject({
      biography: null,
      biographyLanguage: null,
      biographySource: null,
      biographySourceUrl: null,
    });
  });

  it('serves the article link of a Wikipedia biography', () => {
    expect(
      toPersonProfileDto({
        ...person,
        biography: 'Пірс Броснан — ірландський актор.',
        biographyLanguage: 'uk',
        biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
        biographySourceUrl: ARTICLE_URL,
      }),
    ).toMatchObject({
      biographyLanguage: 'uk',
      biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
      biographySourceUrl: ARTICLE_URL,
    });
  });

  it('never links a source other than Wikipedia', () => {
    expect(
      toPersonProfileDto({ ...person, biographySourceUrl: ARTICLE_URL }).biographySourceUrl,
    ).toBeNull();
  });

  it('assembles the page response', () => {
    const dto = toPersonPageResponseDto({
      person,
      groups: [{ group: CREDIT_GROUP.ACTING, total: 1, movies: 1, shows: 0, upcoming: 0 }],
      defaultGroup: CREDIT_GROUP.ACTING,
      comingUp: [],
      knownFor: [creditView],
      credits: { items: [creditView], hasMore: true },
    });

    expect(dto.name).toBe('Brad Pitt');
    expect(dto.knownFor).toHaveLength(1);
    expect(dto.credits).toHaveLength(1);
    expect(dto.hasMore).toBe(true);
    expect(dto.defaultGroup).toBe('acting');
    expect(dto.groups).toHaveLength(1);
  });

  it('marks a person whose details were never synced as a stub', () => {
    expect(toPersonProfileDto({ ...person, detailsSyncedAt: null }).isStub).toBe(true);
    expect(toPersonProfileDto({ ...person, detailsSyncedAt: new Date() }).isStub).toBe(false);
  });

  it('assembles the credits response', () => {
    expect(
      toPersonCreditsResponseDto(
        { group: CREDIT_GROUP.WRITING, items: [creditView], hasMore: true, isStub: false },
        { limit: 1, offset: 24 },
      ),
    ).toEqual({
      group: 'writing',
      data: [expect.objectContaining({ tmdbId: 550 })],
      meta: { count: 1, limit: 1, offset: 24, hasMore: true },
    });
  });

  it('maps the validated query to a service request with only the known fields', () => {
    const query = Object.assign(new PersonCreditsQueryDto(), {
      group: CREDIT_GROUP.WRITING,
      decade: 2010,
    });

    expect(toPersonCreditsRequest(query)).toEqual({
      group: 'writing',
      type: undefined,
      decade: 2010,
      upcoming: false,
      sort: 'newest',
      limit: 24,
      offset: 0,
    });
  });
});
