import type { FollowedPerson, FollowedUpcomingTitle } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { toPersonRow, toUpcomingTile } from './people-rows';

const uk = getDictionary('uk');

const IMAGE = {
  thumb: 'https://image.tmdb.org/t/p/w154/v.jpg',
  small: 'https://image.tmdb.org/t/p/w342/v.jpg',
  medium: 'https://image.tmdb.org/t/p/w500/v.jpg',
  large: 'https://image.tmdb.org/t/p/w780/v.jpg',
  original: 'https://image.tmdb.org/t/p/original/v.jpg',
};

function person(overrides: Partial<FollowedPerson> = {}): FollowedPerson {
  return {
    tmdbId: 137427,
    name: 'Дені Вільнев',
    slug: 'denis-villeneuve',
    profile: IMAGE,
    followedAt: '2026-12-01T10:00:00.000Z',
    notifyGroups: null,
    nextUpcoming: null,
    progress: { seen: 7, total: 25, inCatalog: 20 },
    ...overrides,
  };
}

function upcoming(overrides: Partial<FollowedUpcomingTitle> = {}): FollowedUpcomingTitle {
  return {
    mediaType: 'movie',
    tmdbId: 1170608,
    title: 'Дюна: Частина третя',
    poster: IMAGE,
    releaseDate: '2026-12-15',
    slug: 'dune-part-three',
    people: [
      {
        tmdbId: 137427,
        name: 'Дені Вільнев',
        slug: 'denis-villeneuve',
        profile: null,
        creditGroups: ['directing'],
        character: null,
      },
      {
        tmdbId: 1190668,
        name: 'Тімоті Шаламе',
        slug: 'timothee-chalamet',
        profile: null,
        creditGroups: ['acting'],
        character: 'Пол Атрід',
      },
    ],
    ...overrides,
  };
}

describe('toPersonRow', () => {
  it('links to the person page and counts what the viewer has seen', () => {
    expect(toPersonRow(person(), uk, 'uk')).toEqual({
      key: 137427,
      href: '/people/137427-denis-villeneuve',
      name: 'Дені Вільнев',
      photoUrl: IMAGE.small,
      identity: '7 з 25 переглянуто',
      next: undefined,
      progress: { value: 7, max: 25, label: 'Переглянуто' },
    });
  });

  it('names the next title with its day', () => {
    const next = {
      mediaType: 'movie' as const,
      tmdbId: 1,
      title: 'Дюна: Частина третя',
      poster: null,
      releaseDate: '2026-12-15',
      slug: null,
    };

    expect(toPersonRow(person({ nextUpcoming: next }), uk, 'uk').next).toBe(
      'Скоро: «Дюна: Частина третя», 15 груд',
    );
    expect(
      toPersonRow(person({ nextUpcoming: { ...next, releaseDate: null } }), uk, 'uk').next,
    ).toBe('Скоро: «Дюна: Частина третя»');
  });

  it('draws the initial when the person has no photo', () => {
    expect(toPersonRow(person({ profile: null }), uk, 'uk').photoUrl).toBeUndefined();
  });
});

describe('toUpcomingTile', () => {
  it('shows the poster, the release day and who is in it', () => {
    expect(toUpcomingTile(upcoming())).toEqual({
      key: 'movie:1170608',
      media: { title: 'Дюна: Частина третя', type: 'movie', slug: 'dune-part-three' },
      posterUrl: IMAGE.small,
      date: '2026-12-15',
      note: { text: 'Дені Вільнев, Тімоті Шаламе', tone: 'muted' },
    });
  });

  it('leaves the date out for a title with no release day', () => {
    expect(toUpcomingTile(upcoming({ releaseDate: null })).date).toBeUndefined();
  });

  it('keeps a title that is not in the catalog without a slug', () => {
    expect(toUpcomingTile(upcoming({ slug: null })).media.slug).toBeNull();
  });
});
