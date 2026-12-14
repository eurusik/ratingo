import { PgDialect } from 'drizzle-orm/pg-core';

import { titleSearchFilter, withTitleSearch } from './title-search.sql';

const dialect = new PgDialect();

const render = (query: string) => {
  const { sql, params } = dialect.sqlToQuery(titleSearchFilter(query));
  return { text: sql.replace(/\s+/g, ' '), params };
};

describe('titleSearchFilter', () => {
  it.each(['інтер', 'interstellar', 'Интерстеллар', 'dune'])(
    'matches %s by substring or trigram similarity on every title',
    (query) => {
      const { text, params } = render(query);

      expect(text).toContain('"media_items"."title" ILIKE');
      expect(text).toContain('"media_items"."title" %');
      expect(text).toContain('"media_items"."original_title" %');
      expect(text).toMatch(/<% COALESCE\(immutable_array_to_string/);
      expect(params).toEqual(expect.arrayContaining([query, `%${query}%`]));
    },
  );

  it('matches queries shorter than three characters by substring only', () => {
    const { text, params } = render(' ін ');

    expect(text).toContain('"media_items"."title" ILIKE');
    expect(text).toContain('"media_items"."original_title" ILIKE');
    expect(text).toContain('immutable_array_to_string("media_items"."alternative_titles"');
    expect(text).not.toMatch(/ % \$/);
    expect(text).not.toContain('<%');
    expect(params).toEqual(['%ін%', '%ін%', '%ін%']);
  });

  it('escapes LIKE wildcards typed by the viewer', () => {
    expect(render('5%').params).toEqual(['%5\\%%', '%5\\%%', '%5\\%%']);
  });
});

describe('withTitleSearch', () => {
  const createDb = () => {
    const tx = { execute: jest.fn().mockResolvedValue([]) };
    const db = {
      execute: jest.fn(),
      transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)),
    };
    return { db, tx };
  };

  it('runs on the database directly when there is no search', async () => {
    const { db } = createDb();
    const run = jest.fn().mockResolvedValue('rows');

    await expect(withTitleSearch(db as never, undefined, run)).resolves.toBe('rows');

    expect(db.transaction).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledWith(db);
  });

  it('lowers the word similarity threshold inside a transaction before searching', async () => {
    const { db, tx } = createDb();
    const run = jest.fn().mockResolvedValue('rows');

    await expect(withTitleSearch(db as never, 'dune', run)).resolves.toBe('rows');

    const { sql, params } = dialect.sqlToQuery(tx.execute.mock.calls[0][0]);
    expect(sql).toContain("set_config('pg_trgm.word_similarity_threshold'");
    expect(params).toEqual(['0.3']);
    expect(run).toHaveBeenCalledWith(tx);
  });
});
