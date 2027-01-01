import * as fc from 'fast-check';

import { type TitleStill } from '@/modules/shared/contracts';

import {
  readStillsDocument,
  TITLE_STILLS_PREVIEW_SIZE,
  TITLE_STILLS_SCHEMA_VERSION,
  toStillsPreview,
  withoutHiddenStills,
} from './title-stills.utils';

const stillArb: fc.Arbitrary<TitleStill> = fc.record({
  path: fc.stringMatching(/^\/[a-z]{1,4}\.jpg$/),
  width: fc.integer({ min: 1280, max: 3840 }),
  height: fc.integer({ min: 720, max: 2160 }),
});
const stillsArb = fc.array(stillArb, { maxLength: 40 });

describe('withoutHiddenStills', () => {
  it('leaves out every hidden still and keeps the order of the rest', () => {
    fc.assert(
      fc.property(stillsArb, fc.array(fc.nat(39)), (stills, positions) => {
        const hidden = positions.flatMap((position) => stills[position]?.path ?? []);

        const visible = withoutHiddenStills(stills, hidden);

        expect(visible).toEqual(stills.filter(({ path }) => !hidden.includes(path)));
      }),
    );
  });

  it('shows everything when nothing was ever hidden', () => {
    fc.assert(
      fc.property(stillsArb, (stills) => {
        expect(withoutHiddenStills(stills, null)).toEqual(stills);
      }),
    );
  });
});

describe('toStillsPreview', () => {
  it('counts all stills and carries only the first ones', () => {
    fc.assert(
      fc.property(fc.array(stillArb, { minLength: 1, maxLength: 40 }), (stills) => {
        const preview = toStillsPreview(stills);

        expect(preview?.total).toBe(stills.length);
        expect(preview?.items).toEqual(stills.slice(0, TITLE_STILLS_PREVIEW_SIZE));
      }),
    );
  });

  it('is absent for a title without stills', () => {
    expect(toStillsPreview([])).toBeNull();
  });
});

describe('readStillsDocument', () => {
  const still = { path: '/a.jpg', width: 1920, height: 1080 };

  it('reads what was stored, also an empty list', () => {
    fc.assert(
      fc.property(stillsArb, (stills) => {
        expect(readStillsDocument(TITLE_STILLS_SCHEMA_VERSION, stills)).toEqual(stills);
      }),
    );
  });

  it.each([
    ['another version', TITLE_STILLS_SCHEMA_VERSION + 1, [still]],
    ['a body that is not a list', TITLE_STILLS_SCHEMA_VERSION, { stills: [still] }],
    ['a still without a size', TITLE_STILLS_SCHEMA_VERSION, [still, { path: '/b.jpg' }]],
    ['an empty slot', TITLE_STILLS_SCHEMA_VERSION, [null]],
  ])('does not trust %s', (_, schemaVersion, body) => {
    expect(readStillsDocument(schemaVersion, body)).toBeNull();
  });
});
