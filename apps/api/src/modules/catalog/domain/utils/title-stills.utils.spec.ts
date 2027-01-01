import * as fc from 'fast-check';

import { type TitleStill } from '@/modules/shared/contracts';

import { TITLE_STILLS_PREVIEW_SIZE, toStillsPreview, toVisibleStills } from './title-stills.utils';

const stillArb: fc.Arbitrary<TitleStill> = fc.record({
  path: fc.stringMatching(/^\/[a-z]{1,4}\.jpg$/),
  width: fc.integer({ min: 1280, max: 3840 }),
  height: fc.integer({ min: 720, max: 2160 }),
  episode: fc.constant(null),
});
const stillsArb = fc.array(stillArb, { maxLength: 40 });
const NOTHING_LEFT_OUT = { hiddenStills: null, backdropPath: null, mobileBackdropPath: null };

describe('toVisibleStills', () => {
  it('leaves out every hidden still and keeps the order of the rest', () => {
    fc.assert(
      fc.property(stillsArb, fc.array(fc.nat(39)), (stills, positions) => {
        const hidden = positions.flatMap((position) => stills[position]?.path ?? []);

        const visible = toVisibleStills(stills, { ...NOTHING_LEFT_OUT, hiddenStills: hidden });

        expect(visible).toEqual(stills.filter(({ path }) => !hidden.includes(path)));
      }),
    );
  });

  it('leaves out both backdrops of the page', () => {
    const still = (path: string): TitleStill => ({
      path,
      width: 1920,
      height: 1080,
      episode: null,
    });

    expect(
      toVisibleStills([still('/wide.jpg'), still('/scene.jpg'), still('/phone.jpg')], {
        hiddenStills: null,
        backdropPath: '/wide.jpg',
        mobileBackdropPath: '/phone.jpg',
      }),
    ).toEqual([still('/scene.jpg')]);
  });

  it('shows everything when nothing was ever hidden', () => {
    fc.assert(
      fc.property(stillsArb, (stills) => {
        expect(toVisibleStills(stills, NOTHING_LEFT_OUT)).toEqual(stills);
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
