import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { Logger } from '@nestjs/common';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { MediaSearchQuery } from './media-search.query';

const dialect = new PgDialect();

const dbRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'm1',
  tmdb_id: 157336,
  type: 'movie',
  title: 'Інтерстеллар',
  original_title: 'Interstellar',
  alternative_titles: ['Интерстеллар'],
  slug: 'interstellar',
  poster_path: '/poster.jpg',
  rating: 8.4,
  release_date: '2014-11-05 00:00:00+00',
  ingestion_status: 'ready',
  ...overrides,
});

describe('MediaSearchQuery', () => {
  let tx: { execute: jest.Mock };
  let db: { transaction: jest.Mock };

  const createQuery = (options: { rows?: unknown[]; reject?: Error } = {}) => {
    tx = {
      execute: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockImplementationOnce(() =>
          options.reject ? Promise.reject(options.reject) : Promise.resolve(options.rows ?? []),
        ),
    };
    db = { transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)) };
    return new MediaSearchQuery(db as never);
  };

  const renderedCall = (index: number) =>
    dialect.sqlToQuery(tx.execute.mock.calls[index][0] as SQL);
  const searchSql = () => renderedCall(1);
  const normalizedSearchText = () => searchSql().sql.replace(/\s+/g, ' ');

  it('maps snake_case rows to search results', async () => {
    const query = createQuery({ rows: [dbRow()] });

    const result = await query.execute('інтер', 10);

    expect(result).toEqual([
      {
        id: 'm1',
        tmdbId: 157336,
        type: 'movie',
        title: 'Інтерстеллар',
        originalTitle: 'Interstellar',
        alternativeTitles: ['Интерстеллар'],
        slug: 'interstellar',
        posterPath: '/poster.jpg',
        rating: 8.4,
        releaseDate: new Date('2014-11-05T00:00:00Z'),
        ingestionStatus: 'ready',
      },
    ]);
  });

  it('keeps a missing release date as null', async () => {
    const query = createQuery({ rows: [dbRow({ release_date: null })] });

    const [result] = await query.execute('dune', 10);

    expect(result.releaseDate).toBeNull();
  });

  it('runs inside one transaction and lowers the word similarity threshold first', async () => {
    const query = createQuery();

    await query.execute('игра престолов', 10);

    expect(db.transaction).toHaveBeenCalledTimes(1);
    const { sql: setConfig, params } = renderedCall(0);
    expect(setConfig).toContain("set_config('pg_trgm.word_similarity_threshold'");
    expect(params).toEqual(['0.3']);
    expect(tx.execute).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Ukrainian prefix', 'інтер'],
    ['Ukrainian typo', 'інтерстелар'],
    ['English typo', 'interstelar'],
    ['Russian alternative title', 'Интерстеллар'],
    ['Russian phrase', 'игра престолов'],
    ['English', 'dune'],
    ['Ukrainian capitalised', 'Дюна'],
  ])('builds prefix, word prefix and substring patterns for %s', async (_label, term) => {
    const query = createQuery();

    await query.execute(`  ${term}  `, 10);

    const { params } = searchSql();
    expect(params).toEqual(expect.arrayContaining([term, `${term}%`, `% ${term}%`, `%${term}%`]));
  });

  it('escapes LIKE wildcards in patterns but keeps the raw term for similarity', async () => {
    const query = createQuery();

    await query.execute('100%_a\\b', 10);

    const { params } = searchSql();
    expect(params).toEqual(
      expect.arrayContaining([
        '100%_a\\b',
        '100\\%\\_a\\\\b%',
        '% 100\\%\\_a\\\\b%',
        '%100\\%\\_a\\\\b%',
      ]),
    );
  });

  it('filters candidates only with conditions the trigram indexes can serve', async () => {
    const query = createQuery();

    await query.execute('інтер', 10);

    const text = normalizedSearchText();
    const candidateBlock = text.slice(
      text.indexOf('"media_items"."title" ILIKE'),
      text.indexOf('AND name_match.matches'),
    );
    expect(candidateBlock).toContain('"media_items"."title" %');
    expect(candidateBlock).toContain('"media_items"."original_title" ILIKE');
    expect(candidateBlock).toContain('"media_items"."original_title" %');
    expect(candidateBlock).toContain(
      `COALESCE(immutable_array_to_string("media_items"."alternative_titles", ' '), '') ILIKE`,
    );
    expect(candidateBlock).toMatch(
      /<% COALESCE\(immutable_array_to_string\("media_items"\."alternative_titles", ' '\), ''\)/,
    );
    expect(candidateBlock).not.toContain('unnest');
  });

  it('keeps only eligible, ready, non-deleted titles', async () => {
    const query = createQuery();

    await query.execute('dune', 10);

    const text = normalizedSearchText();
    const { params } = searchSql();
    expect(text).toContain('"media_items"."deleted_at" IS NULL');
    expect(text).toMatch(/"media_items"\."ingestion_status" = \$\d+/);
    expect(text).toMatch(/EXISTS \( SELECT 1 FROM "media_catalog_evaluations" e/);
    expect(params).toEqual(expect.arrayContaining(['ready', 'eligible', 'catalog']));
  });

  const paramAt = (text: string, pattern: RegExp) => {
    const match = pattern.exec(text);
    expect(match).not.toBeNull();
    return searchSql().params[Number(match![1]) - 1];
  };

  it.each([
    ['exact', 0, /WHEN lower\(name\) = lower\(\$(\d+)\) THEN 0/, 'breaking bad'],
    ['prefix', 1, /WHEN name ILIKE \$(\d+) THEN 1/, 'breaking bad%'],
    ['word prefix', 2, /WHEN name ILIKE \$(\d+) THEN 2/, '% breaking bad%'],
    ['substring', 3, /WHEN name ILIKE \$(\d+) THEN 3/, '%breaking bad%'],
  ])('ranks %s matches as tier %i', async (_label, _tier, pattern, expectedParam) => {
    const query = createQuery();

    await query.execute('breaking bad', 10);

    expect(paramAt(normalizedSearchText(), pattern)).toBe(expectedParam);
  });

  it('ranks every other match as fuzzy, last tier, ordered by similarity', async () => {
    const query = createQuery();

    await query.execute('breaking bad', 10);

    const text = normalizedSearchText();
    expect(text).toContain('ELSE 4 END');
    expect(text).toContain(
      'ORDER BY name_match.tier, CASE WHEN name_match.tier = 4 THEN name_match.best_similarity ELSE 0 END DESC, "media_items"."popularity" DESC NULLS LAST, "media_items"."id"',
    );
  });

  it('uses the same substring pattern for the substring tier and the candidate filter', async () => {
    const query = createQuery();

    await query.execute('dune', 10);

    const text = normalizedSearchText();
    const substringTier = paramAt(text, /WHEN name ILIKE \$(\d+) THEN 3/);
    const titleFilter = paramAt(text, /\("media_items"\."title" ILIKE \$(\d+)/);
    expect(substringTier).toBe('%dune%');
    expect(titleFilter).toBe(substringTier);
  });

  it('checks every name of the title: title, original title and alternative titles', async () => {
    const query = createQuery();

    await query.execute('Интерстеллар', 10);

    expect(normalizedSearchText()).toContain(
      `unnest(ARRAY["media_items"."title", "media_items"."original_title"] || COALESCE("media_items"."alternative_titles", '{}')) AS name`,
    );
    expect(normalizedSearchText()).toContain('AND name_match.matches');
  });

  it('passes the limit to the database', async () => {
    const query = createQuery();

    await query.execute('popular', 5);

    const { sql: text, params } = searchSql();
    const limitParam = /LIMIT \$(\d+)/.exec(text);
    expect(limitParam).not.toBeNull();
    expect(params[Number(limitParam![1]) - 1]).toBe(5);
  });

  it('throws a DatabaseException when the database fails', async () => {
    const query = createQuery({ reject: new Error('DB Error') });

    await expect(query.execute('bad', 5)).rejects.toBeInstanceOf(DatabaseException);
  });

  it('logs the query length and limit, never the query text', async () => {
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const query = createQuery({ reject: new Error('DB Error') });

    await expect(query.execute('приватний запит', 5)).rejects.toThrow();

    const logged = errorSpy.mock.calls.map((call) => call.join(' ')).join('\n');
    expect(logged).toContain('"queryLength":15');
    expect(logged).toContain('"limit":5');
    expect(logged).not.toContain('приватний запит');
    errorSpy.mockRestore();
  });

  it('returns an empty list when nothing matches', async () => {
    const query = createQuery({ rows: [] });

    await expect(query.execute('zzznomatch', 10)).resolves.toEqual([]);
  });
});
