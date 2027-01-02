import * as fc from 'fast-check';

import { BACKDROP_MATCH_SCALES, POSTER_MATCH_SCALES } from './constants/title-stills.constants';
import { isCopyOfAny, isOnPromoArt, type MoviePicture } from './movie-stills';
import {
  countSharedTiles,
  type GrayPicture,
  type ReferenceShape,
  toReferenceShape,
  toSceneShape,
} from './picture-match';
import { cropped, drawScene, flat, onPoster, withNoise, withTitle } from './picture-match.testing';

const PROPERTY_RUNS = { numRuns: 25 };
const seed = fc.integer({ min: 1, max: 100_000 });
const twoSeeds = fc.tuple(seed, seed).filter(([first, second]) => first !== second);

const asBackdrop = (picture: GrayPicture): ReferenceShape =>
  toReferenceShape(picture, BACKDROP_MATCH_SCALES);
const asPoster = (picture: GrayPicture): ReferenceShape =>
  toReferenceShape(picture, POSTER_MATCH_SCALES);

describe('picture match', () => {
  it('finds a picture in its version with a title, lighter or darker', () => {
    fc.assert(
      fc.property(seed, fc.double({ min: 0.7, max: 1.2, noNaN: true }), (id, brightness) => {
        const scene = drawScene(id);

        expect(isOnPromoArt(toSceneShape(scene), [asBackdrop(withTitle(scene, brightness))])).toBe(
          true,
        );
      }),
      PROPERTY_RUNS,
    );
  });

  it('finds a picture that was cropped for its version with a title', () => {
    fc.assert(
      fc.property(seed, (id) => {
        const scene = drawScene(id);

        expect(isOnPromoArt(toSceneShape(scene), [asBackdrop(cropped(scene))])).toBe(true);
      }),
      PROPERTY_RUNS,
    );
  });

  it('finds the middle of a picture on a poster', () => {
    fc.assert(
      fc.property(seed, (id) => {
        const scene = drawScene(id);

        expect(isOnPromoArt(toSceneShape(scene), [asPoster(onPoster(scene))])).toBe(true);
      }),
      PROPERTY_RUNS,
    );
  });

  it('does not take two different pictures for one', () => {
    fc.assert(
      fc.property(twoSeeds, ([first, second]) => {
        const scene = toSceneShape(drawScene(first));
        const other = drawScene(second);

        expect(isOnPromoArt(scene, [asBackdrop(other), asPoster(onPoster(other))])).toBe(false);
      }),
      PROPERTY_RUNS,
    );
  });

  it('finds nothing in common with a picture of one color', () => {
    const scene = drawScene(7);

    expect(countSharedTiles(toSceneShape(scene), asBackdrop(flat(90)))).toBe(0);
    expect(countSharedTiles(toSceneShape(flat(90)), asBackdrop(scene))).toBe(0);
    expect(countSharedTiles(toSceneShape(flat(90)), asBackdrop(flat(90)))).toBe(0);
  });

  it('takes a picture saved twice for a copy, and another picture not', () => {
    const toPicture = (path: string, picture: GrayPicture): MoviePicture => ({
      path,
      scene: toSceneShape(picture),
      reference: asBackdrop(picture),
    });
    fc.assert(
      fc.property(twoSeeds, ([first, second]) => {
        const scene = drawScene(first);
        const again = toPicture('/again.jpg', withNoise(scene, second));

        expect(isCopyOfAny(again, [toPicture('/first.jpg', scene)])).toBe(true);
        expect(isCopyOfAny(again, [toPicture('/other.jpg', drawScene(second))])).toBe(false);
        expect(isCopyOfAny(again, [])).toBe(false);
      }),
      PROPERTY_RUNS,
    );
  });
});
