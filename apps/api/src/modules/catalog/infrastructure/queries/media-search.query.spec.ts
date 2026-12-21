import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { Logger } from '@nestjs/common';
import { DatabaseException } from '@/common/exceptions/database.exception';
import {
  parseTitleSearchQuery,
  TitleMatchTier,
  TitleNameKind,
} from '@/modules/shared/title-search';
import { MediaSearchQuery } from './media-search.query';

const dialect = new PgDialect();

const dbRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'm1',
  tmdb_id: 157336,
  type: 'movie',
  title: 'Інтерстеллар',
  original_title: 'Interstellar',
  english_title: 'Interstellar',
  alternative_titles: ['Интерстеллар'],
  slug: 'interstellar',
  poster_path: '/poster.jpg',
  rating: 8.4,
  release_date: '2014-11-05 00:00:00+00',
  ingestion_status: 'ready',
  vote_count: 38664,
  popularity: 31.2,
  match_tier: 1,
  year_matches: false,
  matched_whole_query: true,
  article_stripped: false,
  name_kind: 0,
  has_extra_words: false,
  similarity: 0.5,
  matched_name: 'Інтерстеллар',
  ...overrides,
});

describe('MediaSearchQuery', () => {
  let tx: { execute: jest.Mock };
  let db: { transaction: jest.Mock };

  const createQuery = (results: Array<unknown[] | Error>) => {
    tx = { execute: jest.fn() };
    for (const result of results) {
      tx.execute.mockImplementationOnce(() =>
        result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
      );
    }
    db = { transaction: jest.fn((run: (t: typeof tx) => unknown) => run(tx)) };
    return new MediaSearchQuery(db as never);
  };

  const sqlOfCall = (index: number) =>
    dialect.sqlToQuery(tx.execute.mock.calls[index][0] as SQL).sql.replace(/\s+/g, ' ');

  it('maps rows with their match details', async () => {
    const query = createQuery([[dbRow()]]);

    const [result] = await query.execute(parseTitleSearchQuery('інтер'), 10);

    expect(result).toMatchObject({
      id: 'm1',
      tmdbId: 157336,
      originalTitle: 'Interstellar',
      englishTitle: 'Interstellar',
      releaseDate: new Date('2014-11-05T00:00:00Z'),
      voteCount: 38664,
      popularity: 31.2,
      match: {
        tier: TitleMatchTier.PREFIX,
        nameKind: TitleNameKind.PRIMARY,
        matchedName: 'Інтерстеллар',
        similarity: 0.5,
      },
    });
  });

  it('keeps a missing release date and missing votes as null and zero', async () => {
    const query = createQuery([[dbRow({ release_date: null, vote_count: null })], [], []]);

    const [result] = await query.execute(parseTitleSearchQuery('інтер'), 10);

    expect(result.releaseDate).toBeNull();
    expect(result.voteCount).toBe(0);
  });

  it('stops after strong matches and never runs the fuzzy search', async () => {
    const query = createQuery([[dbRow()]]);

    await query.execute(parseTitleSearchQuery('інтер'), 10);

    expect(tx.execute).toHaveBeenCalledTimes(1);
    expect(sqlOfCall(0)).not.toContain(' % ');
  });

  it('looks for fuzzy matches only when nothing matched strongly', async () => {
    const query = createQuery([[], [], [dbRow({ match_tier: 5 })]]);

    const [result] = await query.execute(parseTitleSearchQuery('інтерстелар'), 10);

    expect(tx.execute).toHaveBeenCalledTimes(3);
    expect(sqlOfCall(1)).toContain('pg_trgm.word_similarity_threshold');
    expect(sqlOfCall(2)).toContain('title_norm("media_items"."title") % title_bare($');
    expect(result.match.tier).toBe(TitleMatchTier.FUZZY);
  });

  it('also looks for fuzzy matches when the only strong match is little known', async () => {
    const obscure = dbRow({ id: 'trap', vote_count: 3, popularity: 0.1, match_tier: 0 });
    const famous = dbRow({ id: 'm1', match_tier: 5, similarity: 0.79 });
    const query = createQuery([[obscure], [], [famous, obscure]]);

    const results = await query.execute(parseTitleSearchQuery('interstelar'), 10);

    expect(results.map((result) => result.id)).toEqual(['trap', 'm1']);
    expect(tx.execute).toHaveBeenCalledTimes(3);
  });

  it('never runs a fuzzy search for a short query', async () => {
    const query = createQuery([[]]);

    await expect(query.execute(parseTitleSearchQuery('ти'), 10)).resolves.toEqual([]);

    expect(tx.execute).toHaveBeenCalledTimes(1);
  });

  it('filters candidates with normalized names the expression indexes serve', async () => {
    const query = createQuery([[]]);
    createQuery([[], [], []]);
    await query.execute(parseTitleSearchQuery('the office'), 10);

    const text = sqlOfCall(0);
    expect(text).toContain(`title_norm("media_items"."title") LIKE '%' || title_norm($`);
    expect(text).toContain(`title_norm("media_items"."original_title") LIKE '%' || title_bare($`);
    expect(text).toContain(
      `title_norm(immutable_array_to_string("media_items"."alternative_titles", ' ')) LIKE '%'`,
    );
  });

  it('matches a short query only from the start of a name', async () => {
    const query = createQuery([[]]);

    await query.execute(parseTitleSearchQuery('ти'), 10);

    expect(sqlOfCall(0)).toContain(`title_norm("media_items"."title") LIKE title_norm($`);
    expect(sqlOfCall(0)).not.toContain(`LIKE '%' || title_norm("`);
  });

  it('keeps only eligible, ready, non-deleted titles', async () => {
    const query = createQuery([[]]);
    createQuery([[], [], []]);
    await query.execute(parseTitleSearchQuery('dune'), 10);

    const text = sqlOfCall(0);
    expect(text).toContain('"media_items"."deleted_at" IS NULL');
    expect(text).toContain('"media_items"."ingestion_status" = $');
    expect(text).toContain('e.context = $');
  });

  it('counts a title as eligible only under the active policy version', async () => {
    const query = createQuery([[], [], []]);
    await query.execute(parseTitleSearchQuery('dune'), 10);

    expect(sqlOfCall(0)).toContain(
      'JOIN "catalog_policies" p ON p.version = e.policy_version AND p.is_active = true',
    );
  });

  it('orders by relevance, then votes, popularity and id', async () => {
    const query = createQuery([[]]);
    createQuery([[], [], []]);
    await query.execute(parseTitleSearchQuery('dune'), 7);

    const { sql: text, params } = dialect.sqlToQuery(tx.execute.mock.calls[0][0] as SQL);
    const order = text.replace(/\s+/g, ' ').split('ORDER BY').at(-1);
    expect(order).toContain('1.5 * log(');
    expect(order).toMatch(
      /DESC, "media_items"."vote_count" DESC NULLS LAST, "media_items"."popularity" DESC NULLS LAST, "media_items"."id" LIMIT \$\d+ ?$/,
    );
    expect(params.at(-1)).toBe(7);
  });

  it('passes the year typed after a title as a separate query variant', async () => {
    const query = createQuery([[]]);
    createQuery([[], [], []]);
    await query.execute(parseTitleSearchQuery('дюна 1984'), 10);

    const { sql: text, params } = dialect.sqlToQuery(tx.execute.mock.calls[0][0] as SQL);
    expect(params).toEqual(expect.arrayContaining(['дюна 1984', 'дюна', 1984]));
    expect(text).toContain('extract(year from "media_items"."release_date")::int = $');
  });

  it('throws a DatabaseException when the database fails', async () => {
    const query = createQuery([new Error('connection lost')]);

    await expect(query.execute(parseTitleSearchQuery('dune'), 10)).rejects.toThrow(
      DatabaseException,
    );
  });

  it('logs the query length and limit, never the query text', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const query = createQuery([new Error('connection lost')]);

    await expect(query.execute(parseTitleSearchQuery('secret'), 10)).rejects.toThrow();

    const logged = JSON.stringify(error.mock.calls);
    expect(logged).toMatch(/queryLength\W+6/);
    expect(logged).not.toContain('secret');
    error.mockRestore();
  });
});
