import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { hasNonLatinLetter } from './script-conditions';

const render = (condition: Parameters<PgDialect['sqlToQuery']>[0]) =>
  new PgDialect().sqlToQuery(condition);

describe('hasNonLatinLetter', () => {
  it('strips Latin and basic characters, then looks for any letter left', () => {
    const { sql: text, params } = render(hasNonLatinLetter(sql`m.original_title`));

    expect(text).toBe(
      "(regexp_replace(coalesce(m.original_title, ''), $1, '', 'g') ~ '[[:alpha:]]')",
    );
    expect(params).toEqual(['[\\u0001-\\u024F\\u1E00-\\u1EFF]']);
  });
});
