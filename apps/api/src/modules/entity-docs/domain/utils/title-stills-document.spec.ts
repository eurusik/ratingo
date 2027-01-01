import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { ENTITY_DOC_KIND } from '../constants/entity-doc.constants';

import {
  readStillsDocument,
  TITLE_STILLS_SCHEMA_VERSION,
  toTitleStillsKey,
} from './title-stills-document';

const stillsArb = fc.array(
  fc.record({
    path: fc.string({ minLength: 1 }),
    width: fc.option(fc.integer({ min: 1, max: 4000 })),
    height: fc.option(fc.integer({ min: 1, max: 4000 })),
    episode: fc.option(fc.record({ seasonNumber: fc.nat(), number: fc.nat() })),
  }),
);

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

describe('readStillsDocument', () => {
  const still = { path: '/a.jpg', width: 1920, height: 1080, episode: null };

  it('reads what was stored, also an empty list', () => {
    fc.assert(
      fc.property(stillsArb, (stills) => {
        expect(readStillsDocument(TITLE_STILLS_SCHEMA_VERSION, stills)).toEqual(stills);
      }),
    );
  });

  it.each([
    ['the promo art of the first version', 1, [still]],
    ['another version', TITLE_STILLS_SCHEMA_VERSION + 1, [still]],
    ['half an episode', TITLE_STILLS_SCHEMA_VERSION, [{ ...still, episode: { number: 1 } }]],
    ['a body that is not a list', TITLE_STILLS_SCHEMA_VERSION, { stills: [still] }],
    ['a still without a size', TITLE_STILLS_SCHEMA_VERSION, [still, { path: '/b.jpg' }]],
    ['an empty slot', TITLE_STILLS_SCHEMA_VERSION, [null]],
  ])('does not trust %s', (_, schemaVersion, body) => {
    expect(readStillsDocument(schemaVersion, body)).toBeNull();
  });
});
