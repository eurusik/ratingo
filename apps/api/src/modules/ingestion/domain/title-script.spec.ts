import fc from 'fast-check';

import { hasNonLatinLetter } from './title-script';

describe('hasNonLatinLetter', () => {
  it.each([['呪術廻戦'], ['오징어 게임'], ['Слуга народу'], ['Shōgun 将軍'], ['Τι Ψυχή']])(
    'finds a non-Latin letter in %p',
    (title) => {
      expect(hasNonLatinLetter(title)).toBe(true);
    },
  );

  it.each([
    ['Tulsa King'],
    ['Le Fabuleux Destin d’Amélie Poulain'],
    ['M3GAN 2.0'],
    ['1984'],
    [''],
    [null],
    [undefined],
  ])('finds none in %p', (title) => {
    expect(hasNonLatinLetter(title)).toBe(false);
  });

  it('never reports text made of ASCII', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary-ascii' }), (text) => {
        expect(hasNonLatinLetter(text)).toBe(false);
      }),
    );
  });
});
