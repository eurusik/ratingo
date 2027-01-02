import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { ENTITY_DOC_KIND } from '../constants/entity-doc.constants';

import {
  readCheckedStills,
  TITLE_STILLS_SCHEMA_VERSION,
  toTitleStillsKey,
  withoutExcluded,
} from './title-stills-document';

const stillsArb = fc.array(
  fc.record({
    path: fc.string({ minLength: 1 }),
    width: fc.option(fc.integer({ min: 1, max: 4000 })),
    height: fc.option(fc.integer({ min: 1, max: 4000 })),
    episode: fc.option(fc.record({ seasonNumber: fc.nat(), number: fc.nat() })),
  }),
);
const typeArb = fc.constantFrom(MediaType.MOVIE, MediaType.SHOW);
const MOVIE_VERSION = TITLE_STILLS_SCHEMA_VERSION[MediaType.MOVIE];

describe('toTitleStillsKey', () => {
  it('keeps a movie and a show with one TMDB id apart', () => {
    expect(toTitleStillsKey({ type: MediaType.MOVIE, tmdbId: 7 })).toEqual({
      kind: ENTITY_DOC_KIND.MOVIE_STILLS,
      tmdbId: 7,
    });
    expect(toTitleStillsKey({ type: MediaType.SHOW, tmdbId: 7 })).toEqual({
      kind: ENTITY_DOC_KIND.SHOW_STILLS,
      tmdbId: 7,
    });
  });
});

describe('readCheckedStills', () => {
  const still = { path: '/a.jpg', width: 1920, height: 1080, episode: null };

  it('reads what was stored, also an empty list', () => {
    fc.assert(
      fc.property(typeArb, stillsArb, (type, body) => {
        const schemaVersion = TITLE_STILLS_SCHEMA_VERSION[type];
        expect(readCheckedStills(type, { schemaVersion, body })).toEqual(body);
      }),
    );
  });

  it.each([
    ['the promo art of the first version', 1, [still]],
    ['a movie list nobody checked for promo art', 2, [still]],
    ['another version', MOVIE_VERSION + 1, [still]],
    ['half an episode', MOVIE_VERSION, [{ ...still, episode: { number: 1 } }]],
    ['a body that is not a list', MOVIE_VERSION, { stills: [still] }],
    ['a still without a size', MOVIE_VERSION, [still, { path: '/b.jpg' }]],
    ['an empty slot', MOVIE_VERSION, [null]],
    ['an unknown mark', MOVIE_VERSION, [{ ...still, excluded: 'yes' }]],
  ])('does not trust %s', (_, schemaVersion, body) => {
    expect(readCheckedStills(MediaType.MOVIE, { schemaVersion, body })).toBeNull();
  });

  it('still reads the lists of shows that were stored before movies were checked', () => {
    expect(readCheckedStills(MediaType.SHOW, { schemaVersion: 2, body: [still] })).toEqual([still]);
  });
});

describe('withoutExcluded', () => {
  it('leaves out the pictures that are not frames', () => {
    const frame = { path: '/frame.jpg', width: 1920, height: 1080, episode: null };

    expect(withoutExcluded([{ ...frame, path: '/promo.jpg', excluded: true }, frame])).toEqual([
      frame,
    ]);
  });
});
