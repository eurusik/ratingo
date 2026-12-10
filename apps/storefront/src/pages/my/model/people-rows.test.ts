import { getDictionary } from '@/shared/i18n';
import {
  toPersonRow,
  toUpcomingTile,
  type FollowedPersonWithMainGroup,
  type UpcomingTitleWithMedia,
} from './people-rows';

const uk = getDictionary('uk');

const IMAGE = {
  thumb: 'https://image.tmdb.org/t/p/w154/v.jpg',
  small: 'https://image.tmdb.org/t/p/w342/v.jpg',
  medium: 'https://image.tmdb.org/t/p/w500/v.jpg',
  large: 'https://image.tmdb.org/t/p/w780/v.jpg',
  original: 'https://image.tmdb.org/t/p/original/v.jpg',
};

function person(overrides: Partial<FollowedPersonWithMainGroup> = {}): FollowedPersonWithMainGroup {
  return {
    tmdbId: 137427,
    name: 'Дені Вільнев',
    slug: 'denis-villeneuve',
    profile: IMAGE,
    followedAt: '2026-12-01T10:00:00.000Z',
    notifyGroups: null,
    nextUpcoming: null,
    progress: { seen: 9, total: 40, inCatalog: 30 },
    mainGroup: 'directing',
    mainGroupProgress: { seen: 7, total: 25, inCatalog: 20 },
    ...overrides,
  };
}

function upcoming(overrides: Partial<UpcomingTitleWithMedia> = {}): UpcomingTitleWithMedia {
  return {
    mediaType: 'movie',
    tmdbId: 1170608,
    title: 'Дюна: Частина третя',
    poster: IMAGE,
    releaseDate: '2026-12-15',
    slug: 'dune-part-three',
    media: { id: 'media-dune-3', slug: 'dune-part-three' },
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
  it('links to the person page and counts what the viewer has seen in the main role', () => {
    expect(toPersonRow(person(), uk, 'uk')).toEqual({
      key: 137427,
      href: '/people/137427-denis-villeneuve',
      name: 'Дені Вільнев',
      photoUrl: IMAGE.small,
      identity: 'Режисура · 7 з 25 переглянуто',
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

  it('counts all the work when the person has no main role', () => {
    const row = toPersonRow(person({ mainGroup: null, mainGroupProgress: null }), uk, 'uk');

    expect(row.identity).toBe('9 з 40 переглянуто');
    expect(row.progress).toEqual({ value: 9, max: 40, label: 'Переглянуто' });
  });

  it('names the acting role the way the person page does', () => {
    const actor = person({
      mainGroup: 'acting',
      mainGroupProgress: { seen: 9, total: 31, inCatalog: 31 },
    });

    expect(toPersonRow(actor, uk, 'uk').identity).toBe('Акторські ролі · 9 з 31 переглянуто');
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
      saveMedia: {
        mediaItemId: 'media-dune-3',
        title: 'Дюна: Частина третя',
        type: 'movie',
        slug: 'dune-part-three',
      },
      posterUrl: IMAGE.small,
      date: '2026-12-15',
      note: { text: 'Дені Вільнев, Тімоті Шаламе', tone: 'muted' },
    });
  });

  it('leaves the date out for a title with no release day', () => {
    expect(toUpcomingTile(upcoming({ releaseDate: null })).date).toBeUndefined();
  });

  it('keeps a title that is not in the catalog unlinked and unsavable', () => {
    const tile = toUpcomingTile(upcoming({ slug: null, media: null }));

    expect(tile.media.slug).toBeNull();
    expect(tile.saveMedia).toBeUndefined();
  });
});
