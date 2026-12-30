import * as fc from 'fast-check';

import { ImageKind, MAX_IMAGES, MAX_IMAGES_PER_LANGUAGE } from '../constants/image.constants';
import { NO_LANGUAGE } from '../constants/language.constants';
import type { RatedImage } from '../entities/title-image.entity';

import { arrangeImages } from './title-image-list.policy';

const languages = fc.constantFrom('uk', 'en', 'ja', 'ru', NO_LANGUAGE);
const images: fc.Arbitrary<RatedImage[]> = fc
  .array(fc.record({ language: languages, rating: fc.integer({ min: 0, max: 10 }) }), {
    maxLength: 400,
  })
  .map((list) =>
    list.map((image, index) => ({ ...image, path: `/${index}.jpg`, width: 500, height: 750 })),
  );
const options = {
  kind: ImageKind.POSTER,
  originalLanguage: 'ja',
  blockedLanguages: ['ru'],
};

describe('arrangeImages', () => {
  it('never offers a blocked language, repeats or more than the limits', () => {
    fc.assert(
      fc.property(images, (list) => {
        const arranged = arrangeImages(list, options);
        expect(arranged.some(({ language }) => language === 'ru')).toBe(false);
        expect(new Set(arranged).size).toBe(arranged.length);
        expect(arranged.length).toBeLessThanOrEqual(MAX_IMAGES);
        for (const language of ['uk', 'ja', NO_LANGUAGE, 'en']) {
          const count = arranged.filter((image) => image.language === language).length;
          const available = list.filter((image) => image.language === language).length;
          expect(count).toBe(Math.min(available, MAX_IMAGES_PER_LANGUAGE));
        }
      }),
    );
  });

  it.each([
    { kind: ImageKind.POSTER, order: ['uk', 'ja', NO_LANGUAGE, 'en'] },
    { kind: ImageKind.BACKDROP, order: [NO_LANGUAGE, 'uk', 'ja', 'en'] },
  ])('puts a $kind that fits best first', ({ kind, order }) => {
    fc.assert(
      fc.property(images, (list) => {
        const ranks = arrangeImages(list, { ...options, kind }).map(({ language }) =>
          order.indexOf(language ?? ''),
        );
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      }),
    );
  });

  it('does not depend on the order of the source', () => {
    fc.assert(
      fc.property(images, (list) => {
        expect(arrangeImages([...list].reverse(), options)).toEqual(arrangeImages(list, options));
      }),
    );
  });

  it('puts better rated pictures of one language first', () => {
    const image = (path: string, rating: number): RatedImage => ({
      path,
      rating,
      language: 'uk',
      width: 500,
      height: 750,
    });

    expect(
      arrangeImages([image('/b', 5), image('/c', 8), image('/a', 5)], options).map(
        ({ path }) => path,
      ),
    ).toEqual(['/c', '/a', '/b']);
  });
});
