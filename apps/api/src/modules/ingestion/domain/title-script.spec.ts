import fc from 'fast-check';

import { hasNonLatinLetter, isSameTitle, needsEnglishTitle } from './title-script';

describe('hasNonLatinLetter', () => {
  it('finds nothing in empty input', () => {
    expect(hasNonLatinLetter('')).toBe(false);
    expect(hasNonLatinLetter(null)).toBe(false);
    expect(hasNonLatinLetter(undefined)).toBe(false);
  });

  it('never reports text made of ASCII', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary-ascii' }), (text) => {
        expect(hasNonLatinLetter(text)).toBe(false);
      }),
    );
  });

  it('keeps finding a non-Latin letter wherever it sits in Latin text', () => {
    fc.assert(
      fc.property(
        fc.string({ unit: 'binary-ascii' }),
        fc.constantFrom('呪', '오', 'Ж', 'Ψ', 'א'),
        fc.string({ unit: 'binary-ascii' }),
        (before, letter, after) => {
          expect(hasNonLatinLetter(`${before}${letter}${after}`)).toBe(true);
        },
      ),
    );
  });
});

describe('isSameTitle', () => {
  it('ignores surrounding spaces', () => {
    fc.assert(
      fc.property(fc.string(), fc.string({ unit: fc.constantFrom(' ', '\t') }), (title, pad) => {
        expect(isSameTitle(title, `${pad}${title}${pad}`)).toBe(true);
      }),
    );
  });

  it('ignores letter case', () => {
    expect(isSameTitle('Слуга народу', 'СЛУГА НАРОДУ')).toBe(true);
    expect(isSameTitle('Кухня', 'Кухні')).toBe(false);
  });
});

describe('needsEnglishTitle', () => {
  it.each([
    ['Магічна битва', '呪術廻戦', true],
    ['Гра в кальмара', '오징어 게임', true],
    ['Кухня', 'Кухня', false],
    ['Слуга народу', ' слуга НАРОДУ ', false],
    ['Амелі', "Le Fabuleux Destin d'Amélie Poulain", false],
    ['Без оригіналу', null, false],
    ['Без оригіналу', undefined, false],
  ])('%p with original %p needs English: %p', (title, original, expected) => {
    expect(needsEnglishTitle(title, original)).toBe(expected);
  });

  it('never needs English when the original equals the title', () => {
    fc.assert(
      fc.property(fc.string(), (title) => {
        expect(needsEnglishTitle(title, title)).toBe(false);
      }),
    );
  });
});
