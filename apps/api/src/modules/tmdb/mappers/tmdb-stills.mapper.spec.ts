import * as fc from 'fast-check';

import { type TmdbImage } from '../types/tmdb-api.types';

import { MAX_TITLE_STILLS, MIN_STILL_WIDTH, toPromoArt, toTitleStills } from './tmdb-stills.mapper';

const backdrop = (file_path: string, overrides: Partial<TmdbImage> = {}): TmdbImage => ({
  file_path,
  iso_639_1: null,
  width: 3840,
  height: 2160,
  vote_average: 5,
  ...overrides,
});

const anyBackdrop = fc.record({
  file_path: fc.integer({ min: 0, max: 400 }).map((id) => `/${id}.jpg`),
  iso_639_1: fc.constantFrom(null, 'xx', 'en', 'uk'),
  width: fc.integer({ min: 300, max: 3840 }),
  height: fc.integer({ min: 200, max: 2160 }),
  vote_average: fc.integer({ min: 0, max: 10 }),
});

describe('toTitleStills', () => {
  it('keeps pictures without text and leaves the best rated first', () => {
    const stills = toTitleStills([
      backdrop('/plain.jpg', { vote_average: 5.1 }),
      backdrop('/english.jpg', { iso_639_1: 'en', vote_average: 9 }),
      backdrop('/best.jpg', { iso_639_1: 'xx', vote_average: 5.9 }),
    ]);

    expect(stills).toEqual([
      { path: '/best.jpg', width: 3840, height: 2160, episode: null },
      { path: '/plain.jpg', width: 3840, height: 2160, episode: null },
    ]);
  });

  it('leaves out pictures too small for a full screen', () => {
    expect(
      toTitleStills([
        backdrop('/small.jpg', { width: MIN_STILL_WIDTH - 1 }),
        backdrop('/enough.jpg', { width: MIN_STILL_WIDTH }),
      ]),
    ).toEqual([expect.objectContaining({ path: '/enough.jpg' })]);
  });

  it('gives the same unique bounded list for any order of the same pictures', () => {
    const uniqueBackdrops = fc.uniqueArray(anyBackdrop, {
      selector: ({ file_path }) => file_path,
      maxLength: 400,
    });

    fc.assert(
      fc.property(uniqueBackdrops, (backdrops) => {
        const stills = toTitleStills(backdrops);

        expect(stills).toEqual(toTitleStills([...backdrops].reverse()));
        expect(stills.length).toBeLessThanOrEqual(MAX_TITLE_STILLS);
        expect(new Set(stills.map(({ path }) => path)).size).toBe(stills.length);
      }),
    );
  });
});

describe('toPromoArt', () => {
  it('takes backdrops with a title and every poster, the best rated first', () => {
    const backdrops = [
      backdrop('/plain.jpg'),
      backdrop('/no-language.jpg', { iso_639_1: 'xx' }),
      backdrop('/uk.jpg', { iso_639_1: 'uk', vote_average: 4, width: 700 }),
      backdrop('/en.jpg', { iso_639_1: 'en', vote_average: 8 }),
    ];
    const posters = [backdrop('/poster.jpg', { vote_average: 1 }), backdrop('/best-poster.jpg')];

    expect(toPromoArt(backdrops, posters)).toEqual({
      titledBackdrops: ['/en.jpg', '/uk.jpg'],
      posters: ['/best-poster.jpg', '/poster.jpg'],
    });
  });

  it('never calls one picture both a possible frame and promo art', () => {
    const uniqueBackdrops = fc.uniqueArray(anyBackdrop, {
      selector: ({ file_path }) => file_path,
      maxLength: 400,
    });

    fc.assert(
      fc.property(uniqueBackdrops, (backdrops) => {
        const stills = new Set(toTitleStills(backdrops).map(({ path }) => path));
        const { titledBackdrops, posters } = toPromoArt(backdrops, backdrops);

        expect(titledBackdrops.some((path) => stills.has(path))).toBe(false);
        expect(titledBackdrops.length).toBeLessThanOrEqual(80);
        expect(posters.length).toBeLessThanOrEqual(60);
      }),
    );
  });
});
