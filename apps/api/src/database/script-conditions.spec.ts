import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { hasNonLatinLetter as hasNonLatinLetterInText } from '@/modules/ingestion/domain/title-script';

import { hasCyrillicLetter, hasNonLatinLetter, sourceNameLanguage } from './script-conditions';

const render = (condition: Parameters<PgDialect['sqlToQuery']>[0]) =>
  new PgDialect().sqlToQuery(condition);

const { sql: conditionSql, params } = render(hasNonLatinLetter(sql`m.original_title`));
const [latinClass] = params as string[];

function sqlConditionMirroredInJs(text: string): boolean {
  return /\p{Alphabetic}/u.test(text.replace(new RegExp(latinClass, 'gu'), ''));
}

const SHARED_CASES: readonly [string, boolean][] = [
  ['呪術廻戦', true],
  ['오징어 게임', true],
  ['Слуга народу', true],
  ['Shōgun 将軍', true],
  ['Τι Ψυχή', true],
  ['Ⅻ', true],
  ['Ⓐ', true],
  ['Tulsa King', false],
  ['Le Fabuleux Destin d’Amélie Poulain', false],
  ['M3GAN 2.0', false],
  ['1984', false],
  ['', false],
  ['Ðiðrik ß ǅemal ạ', false],
  ['Ꞵeta ⱥ ꬰ ʃ', false],
  ['Ｔｏｋｙｏ', false],
  ['Cafe\u0301', false],
];

describe('hasNonLatinLetter', () => {
  it('strips Latin characters, then looks for any letter left', () => {
    expect(conditionSql).toBe(
      "(regexp_replace(coalesce(m.original_title, ''), $1, '', 'g') ~ '[[:alpha:]]')",
    );
    expect(latinClass).toBe(
      '[\\u0001-\\u036F\\u1E00-\\u1EFF\\u2C60-\\u2C7F\\uA720-\\uA7FF\\uAB30-\\uAB6F\\uFF21-\\uFF3A\\uFF41-\\uFF5A]',
    );
  });

  it.each(SHARED_CASES)(
    '%p has a non-Latin letter: %p, in the code and in a JS mirror of the SQL condition',
    (text, expected) => {
      expect(sqlConditionMirroredInJs(text)).toBe(expected);
      expect(hasNonLatinLetterInText(text)).toBe(expected);
    },
  );
});

describe('hasCyrillicLetter', () => {
  const { sql: conditionSql, params } = render(hasCyrillicLetter(sql`m.title`));
  const [cyrillicClass] = params as string[];

  it('looks for one Cyrillic letter in the text', () => {
    expect(conditionSql).toBe('(m.title ~ $1)');
  });

  it.each([
    ['Їжак', true],
    ['Ґ', true],
    ['Avatar: Вогонь і попіл', true],
    ['Tulsa King', false],
    ['呪術廻戦', false],
    ['1984', false],
    ['', false],
  ])('%p has a Cyrillic letter: %p', (text, expected) => {
    expect(new RegExp(cyrillicClass, 'u').test(text)).toBe(expected);
  });
});

describe('sourceNameLanguage', () => {
  it('labels a Latin name of a non-Latin-script show as English, else keeps the show language', () => {
    const { sql: text, params } = render(sourceNameLanguage(sql`e.name`, sql`m.lang`));

    expect(text).toContain('WHEN lower(btrim(m.lang)) IN (');
    expect(text).toContain("AND NOT (regexp_replace(coalesce(e.name, ''),");
    expect(text).toContain('::text');
    expect(text).toContain('ELSE m.lang');
    expect(params).toEqual(expect.arrayContaining(['ja', 'ko', 'zh', 'cn', 'ru', 'en']));
    expect(params).not.toContain('fr');
  });
});
