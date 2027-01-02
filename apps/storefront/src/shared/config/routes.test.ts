import {
  isBrowsePath,
  isModerationPath,
  isSettingsPath,
  mediaCastRoute,
  mediaCrewRoute,
  mediaReviewsRoute,
  moderationChangeRoute,
  parseBannerHash,
  parseReviewThreadHash,
  reviewThreadRoute,
  parsePersonParam,
  personIdOfPath,
  personRoute,
  publicProfileRoute,
  showSeasonRoute,
} from './routes';

describe('isBrowsePath', () => {
  it.each([
    ['/browse', true],
    ['/browse/shows-trending', true],
    ['/browse-later', false],
    ['/shows/klinika', false],
    ['/', false],
  ])('treats %s as browse: %s', (pathname, expected) => {
    expect(isBrowsePath(pathname)).toBe(expected);
  });
});

describe('moderation routes', () => {
  it.each([
    ['/moderation', true],
    [moderationChangeRoute('change-1'), true],
    ['/moderation-later', false],
    ['/', false],
  ])('treats %s as moderation: %s', (pathname, expected) => {
    expect(isModerationPath(pathname)).toBe(expected);
  });
});

describe('isSettingsPath', () => {
  it.each([
    ['/settings', true],
    ['/settings/privacy', true],
    ['/settings-old', false],
    ['/my', false],
  ])('treats %s as settings: %s', (pathname, expected) => {
    expect(isSettingsPath(pathname)).toBe(expected);
  });
});

describe('publicProfileRoute', () => {
  it('puts the username under /u', () => {
    expect(publicProfileRoute('ivan_42')).toBe('/u/ivan_42');
  });
});

describe('parseBannerHash', () => {
  it('takes the notifications out and keeps the rest of the hash', () => {
    expect(parseBannerHash('#thread=r-1&reply=a-1&notification=n-1,n-2')).toEqual({
      notificationIds: ['n-1', 'n-2'],
      hash: '#thread=r-1&reply=a-1',
    });
    expect(parseBannerHash('#notification=n-1')).toEqual({ notificationIds: ['n-1'], hash: '' });
  });

  it('takes nothing but ids', () => {
    expect(parseBannerHash('#notification=..%2Fread-all')).toBeNull();
    expect(parseBannerHash('#thread=r-1')).toBeNull();
  });
});

describe('reviewThreadRoute', () => {
  it.each([
    { reviewId: 'r-1', replyId: 'a-2' },
    { reviewId: 'r-1', replyId: null },
  ])('points at the thread in the hash and reads it back: %j', (link) => {
    const route = reviewThreadRoute('show', 'shogun', link);

    expect(route.startsWith('/shows/shogun/reviews#')).toBe(true);
    expect(parseReviewThreadHash(route.slice(route.indexOf('#')))).toEqual(link);
  });

  it('ignores any other hash', () => {
    expect(parseReviewThreadHash('')).toBeNull();
    expect(parseReviewThreadHash('#reviews')).toBeNull();
  });

  it('takes nothing but ids from the hash', () => {
    expect(parseReviewThreadHash('#thread=media%2Fsome-id')).toBeNull();
    expect(parseReviewThreadHash('#thread=..')).toBeNull();
    expect(parseReviewThreadHash('#thread=r-1&reply=..%2Fa')).toEqual({
      reviewId: 'r-1',
      replyId: null,
    });
  });
});

describe('mediaReviewsRoute', () => {
  it('nests the reviews list under the title page', () => {
    expect(mediaReviewsRoute('movie', 'dune-part-two')).toBe('/movies/dune-part-two/reviews');
    expect(mediaReviewsRoute('show', 'андор')).toBe(
      `/shows/${encodeURIComponent('андор')}/reviews`,
    );
  });
});

describe('mediaCastRoute and mediaCrewRoute', () => {
  it('nest the cast and the crew under the title page', () => {
    expect(mediaCastRoute('movie', 'dune-part-two')).toBe('/movies/dune-part-two/cast');
    expect(mediaCrewRoute('show', 'андор')).toBe(`/shows/${encodeURIComponent('андор')}/crew`);
  });
});

describe('showSeasonRoute', () => {
  it('links to a season of the show when one is given', () => {
    expect(showSeasonRoute('arcane')).toBe('/shows/arcane');
    expect(showSeasonRoute('arcane', 2)).toBe('/shows/arcane?season=2');
  });
});

describe('personIdOfPath', () => {
  it.each([
    ['/people/137427-denis-villeneuve', 137427],
    ['/people/137427', 137427],
    ['/people/denis', null],
    ['/movies/137427-dune', null],
  ])('reads %s as %s', (path, id) => {
    expect(personIdOfPath(path)).toBe(id);
  });
});

describe('personRoute', () => {
  it('puts the TMDB id before the slug', () => {
    expect(personRoute(137427, 'denis-villeneuve')).toBe('/people/137427-denis-villeneuve');
  });

  it('keeps the bare id when the name gave no slug', () => {
    expect(personRoute(137427, '')).toBe('/people/137427');
  });
});

describe('parsePersonParam', () => {
  it.each([
    ['137427-denis-villeneuve', { tmdbId: 137427, slug: 'denis-villeneuve' }],
    ['137427', { tmdbId: 137427, slug: '' }],
    ['137427-', { tmdbId: 137427, slug: '' }],
    ['287-brad-pitt-2', { tmdbId: 287, slug: 'brad-pitt-2' }],
  ])('reads %s', (param, expected) => {
    expect(parsePersonParam(param)).toEqual(expected);
  });

  it.each([
    'denis-villeneuve',
    '',
    '-137427',
    '0-nobody',
    '0137427-denis-villeneuve',
    '12a-name',
    '99999999999999999999-big',
  ])('rejects %s', (param) => {
    expect(parsePersonParam(param)).toBeNull();
  });

  it('reads back what personRoute wrote', () => {
    const param = personRoute(287, 'brad-pitt').split('/').at(-1) ?? '';
    expect(parsePersonParam(param)).toEqual({ tmdbId: 287, slug: 'brad-pitt' });
  });
});
