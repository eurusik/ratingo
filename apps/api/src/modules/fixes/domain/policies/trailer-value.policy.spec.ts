import * as fc from 'fast-check';

import { MAX_TRAILER_NAME_LENGTH } from '../constants/trailer.constants';
import type { TrailerText } from '../entities/trailer.entity';
import { FixValueProblem } from '../errors/fix.errors';

import {
  acceptTrailerText,
  decodeTrailer,
  encodeTrailer,
  shortenVideoName,
  suggestTrailerLanguage,
} from './trailer-value.policy';

const LONGEST = 'я'.repeat(MAX_TRAILER_NAME_LENGTH);

describe('acceptTrailerText', () => {
  it.each(['uk', 'en', 'de', 'zxx', 'und'])('takes the language %p', (language) => {
    expect(acceptTrailerText({ name: '  Офіційний \n трейлер ', language }, ['ru'])).toEqual({
      name: 'Офіційний трейлер',
      language,
    });
  });

  it.each<[Partial<TrailerText>, string]>([
    [{ language: 'uk' }, FixValueProblem.EMPTY],
    [{ name: ' \u200b ', language: 'uk' }, FixValueProblem.EMPTY],
    [{ name: `${LONGEST}я`, language: 'uk' }, FixValueProblem.TOO_LONG],
    [{ name: 'Трейлер' }, FixValueProblem.LANGUAGE_REQUIRED],
    [{ name: 'Трейлер', language: 'UK' }, FixValueProblem.LANGUAGE_REQUIRED],
    [{ name: 'Трейлер', language: 'ukr' }, FixValueProblem.LANGUAGE_REQUIRED],
    [{ name: 'Трейлер', language: 'ru' }, FixValueProblem.LANGUAGE_BLOCKED],
  ])('refuses %p', (text, problem) => {
    expect(() => acceptTrailerText(text, ['ru'])).toThrow(expect.objectContaining({ problem }));
  });
});

describe('a stored trailer', () => {
  it('is read back as it was written, always as the same text', () => {
    const trailers = fc.record({
      isAdded: fc.boolean(),
      isHidden: fc.boolean(),
      language: fc.constantFrom('uk', 'en'),
      name: fc.string(),
    });
    fc.assert(
      fc.property(trailers, (trailer) => {
        expect(decodeTrailer(encodeTrailer(trailer))).toEqual(trailer);
        const { name, language, isHidden, isAdded } = trailer;
        expect(encodeTrailer({ name, language, isHidden, isAdded })).toBe(encodeTrailer(trailer));
      }),
    );
  });

  it.each([null, '', 'Трейлер', '1917', 'null', '[]', '{"name":"Трейлер"}'])(
    'is not %p',
    (stored) => {
      expect(decodeTrailer(stored)).toBeNull();
    },
  );
});

describe('a name from YouTube', () => {
  it('is cut to our limit without breaking an emoji', () => {
    expect(shortenVideoName(`${'🚀'.repeat(MAX_TRAILER_NAME_LENGTH)}!`)).toBe(
      '🚀'.repeat(MAX_TRAILER_NAME_LENGTH),
    );
    expect(shortenVideoName(' Dune:\n Part Two ')).toBe('Dune: Part Two');
  });

  it('gives the language away only when it is Ukrainian', () => {
    expect(suggestTrailerLanguage('Дюна: Частина друга | Офіційний трейлер')).toBe('uk');
    expect(suggestTrailerLanguage('Dune: Part Two | Official Trailer')).toBeNull();
    expect(suggestTrailerLanguage('')).toBeNull();
  });
});
