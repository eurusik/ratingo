import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { hasNonLatinLetter as hasNonLatinLetterInText } from '@/modules/ingestion/domain/title-script';

import { hasNonLatinLetter } from './script-conditions';

const render = (condition: Parameters<PgDialect['sqlToQuery']>[0]) =>
  new PgDialect().sqlToQuery(condition);

const { sql: conditionSql, params } = render(hasNonLatinLetter(sql`m.original_title`));
const [latinClass] = params as string[];

function postgresVerdict(text: string): boolean {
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

  it.each(SHARED_CASES)('%p has a non-Latin letter: %p, in SQL and in code', (text, expected) => {
    expect(postgresVerdict(text)).toBe(expected);
    expect(hasNonLatinLetterInText(text)).toBe(expected);
  });
});
