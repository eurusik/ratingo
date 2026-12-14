import { PgDialect } from 'drizzle-orm/pg-core';

import { titleSearchFilter } from './title-search.sql';

const dialect = new PgDialect();

const render = (query: string) => {
  const { sql, params } = dialect.sqlToQuery(titleSearchFilter(query));
  return { text: sql.replace(/\s+/g, ' '), params };
};

describe('titleSearchFilter', () => {
  it('checks the title, the original title and every alternative title one by one', () => {
    const { text } = render('dune');

    expect(text).toContain(
      `EXISTS (SELECT 1 FROM unnest(ARRAY["media_items"."title", "media_items"."original_title"] || COALESCE("media_items"."alternative_titles", '{}')) AS name WHERE`,
    );
    expect(text).not.toContain('<%');
    expect(text).not.toContain('immutable_array_to_string');
  });

  it.each(['інтер', 'інтерстелар', 'interstellar', 'Интерстеллар', 'dune'])(
    'matches %s by substring or trigram similarity of a single name',
    (query) => {
      const { text, params } = render(`  ${query} `);

      expect(text).toContain('WHERE (name ILIKE $1 OR name % $2)');
      expect(params).toEqual([`%${query}%`, query]);
    },
  );

  it('matches queries shorter than three characters by substring only', () => {
    const { text, params } = render(' ін ');

    expect(text).toContain('WHERE name ILIKE $1)');
    expect(text).not.toContain(' % ');
    expect(params).toEqual(['%ін%']);
  });

  it('escapes LIKE wildcards typed by the viewer', () => {
    expect(render('5%').params).toEqual(['%5\\%%']);
  });
});
