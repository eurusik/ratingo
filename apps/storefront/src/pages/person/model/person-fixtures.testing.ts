import type { components } from '@ratingo/api-contract';
import type { PersonCredit, PersonPage } from '@/shared/api';

type Image = components['schemas']['ImageDto'];

export function imageFixture(name: string): Image {
  return {
    thumb: `thumb/${name}`,
    small: `small/${name}`,
    medium: `medium/${name}`,
    large: `large/${name}`,
    original: `original/${name}`,
  };
}

export function creditFixture(overrides: Partial<PersonCredit> = {}): PersonCredit {
  return {
    mediaType: 'movie',
    tmdbId: 438631,
    title: 'Дюна',
    originalTitle: 'Dune',
    poster: null,
    releaseDate: '2021-09-15',
    creditGroups: ['directing'],
    jobs: ['Director'],
    character: null,
    episodeCount: null,
    episodicGroups: [],
    voteCount: 12000,
    voteAverage: 7.8,
    isUpcoming: false,
    status: 'Released',
    media: {
      id: 'media-dune',
      slug: 'dune',
      stats: { qualityScore: 80 },
      externalRatings: { imdb: 8, rottenTomatoes: 83 },
    },
    ...overrides,
  };
}

export function personFixture(overrides: Partial<PersonPage> = {}): PersonPage {
  return {
    tmdbId: 137427,
    slug: 'denis-villeneuve',
    name: 'Дені Вільнев',
    profile: null,
    biography: 'Франко-канадський режисер.',
    biographyLanguage: 'uk',
    biographySource: 'tmdb',
    biographySourceUrl: null,
    birthday: '1967-10-03',
    deathday: null,
    placeOfBirth: 'Trois-Rivières, Québec, Canada',
    knownForDepartment: 'Directing',
    isStub: false,
    comingUp: [],
    knownFor: [],
    groups: [
      { group: 'directing', total: 25, movies: 20, shows: 5, upcoming: 2 },
      { group: 'writing', total: 10, movies: 10, shows: 0, upcoming: 0 },
    ],
    defaultGroup: 'directing',
    credits: [creditFixture()],
    hasMore: false,
    ...overrides,
  };
}
