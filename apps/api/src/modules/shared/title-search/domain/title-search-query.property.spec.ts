import * as fc from 'fast-check';

import { parseTitleSearchQuery, TITLE_SEARCH_LIMITS } from './title-search-query';

const word = fc.stringMatching(/^[a-zа-яіїєґ]{1,8}$/u);
const releaseYear = fc.integer({
  min: TITLE_SEARCH_LIMITS.EARLIEST_RELEASE_YEAR,
  max: TITLE_SEARCH_LIMITS.LATEST_RELEASE_YEAR,
});

describe('parseTitleSearchQuery (property-based)', () => {
  it('collapses whitespace and parses the same text the same way twice', () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const parsed = parseTitleSearchQuery(raw);
        expect(parsed.text).not.toMatch(/^\s|\s$|\s{2}/u);
        expect(parseTitleSearchQuery(parsed.text)).toEqual(parsed);
      }),
    );
  });

  it('reads a trailing release year after a title as a year', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 4 }), releaseYear, (words, year) => {
        const title = words.join(' ');
        expect(parseTitleSearchQuery(` ${title}   ${year} `)).toMatchObject({
          yearlessText: title,
          year,
        });
      }),
    );
  });

  it('keeps a year-like title such as 1917 as plain text', () => {
    fc.assert(
      fc.property(releaseYear, (year) => {
        expect(parseTitleSearchQuery(String(year))).toMatchObject({
          yearlessText: null,
          year: null,
        });
      }),
    );
  });

  it('ignores numbers outside the release year range', () => {
    expect(parseTitleSearchQuery('room 1408')).toMatchObject({ yearlessText: null, year: null });
    expect(parseTitleSearchQuery('room 9999')).toMatchObject({ yearlessText: null, year: null });
  });
});

describe('parseTitleSearchQuery', () => {
  it.each(['твоє імʼя', 'твоє ім’я', 'твоє ім`я'])('sends %s with a plain apostrophe', (query) => {
    expect(parseTitleSearchQuery(query).text).toBe("твоє ім'я");
  });

  it.each([
    ['ти', true],
    ['it', true],
    ['1+1', true],
    ['вона', false],
  ])('treats %s as short: %s', (query, isShort) => {
    expect(parseTitleSearchQuery(query).isShort).toBe(isShort);
  });

  it.each([
    ['千と千尋', true],
    ['ปลาวาฬ', true],
    ['기생충', false],
    ['дюна', false],
  ])('detects a script written without spaces in %s: %s', (query, unspaced) => {
    expect(parseTitleSearchQuery(query).usesUnspacedScript).toBe(unspaced);
  });
});
