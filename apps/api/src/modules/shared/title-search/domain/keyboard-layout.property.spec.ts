import * as fc from 'fast-check';

import { toUkrainianLayout, typedInLatinLayout } from './keyboard-layout';

const LATIN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const UKRAINIAN_KEYS = 'йцукенгшщзхїфівапролджєячсмитьбю';

describe('keyboard layout (property-based)', () => {
  it('turns every letter key typed in the Latin layout into the Ukrainian letter on that key', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: LATIN_KEYS.length - 1 }), { maxLength: 20 }),
        (keys) => {
          const typed = keys.map((key) => LATIN_KEYS[key]).join('');
          const meant = keys.map((key) => UKRAINIAN_KEYS[key]).join('');
          expect(toUkrainianLayout(typed)).toBe(meant);
        },
      ),
    );
  });

  it('keeps spaces, digits and other characters as they are', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9 \-!?]*$/u), (text) => {
        expect(toUkrainianLayout(text)).toBe(text);
      }),
    );
  });
});

describe('keyboard layout', () => {
  it.each([
    ['Rhbr', 'крик'],
    ['Vfnhbwz', 'матриця'],
    ['l.yf', 'дюна'],
    ['l;jrth', 'джокер'],
    ['uhf ghtcnjksd', 'гра престолів'],
  ])('reads %s as %s', (typed, meant) => {
    expect(toUkrainianLayout(typed)).toBe(meant);
  });

  it.each([
    ['dune', true],
    ['Дюна', false],
    ['Бамблбs', false],
    ['2049', false],
  ])('treats %s as typed in the Latin layout: %s', (text, latin) => {
    expect(typedInLatinLayout(text)).toBe(latin);
  });
});
