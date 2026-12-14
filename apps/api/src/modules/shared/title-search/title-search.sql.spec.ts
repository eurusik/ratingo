import { type SQL, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { parseTitleSearchQuery, TITLE_RANKING_WEIGHTS } from './domain';
import {
  catalogTitleCandidates,
  mediaItemNames,
  titleMatchLateral,
  scopedTitleSearch,
  TitleSearchMode,
  titleSearchOrder,
  titleSearchRelevance,
  toTitleMatch,
} from './title-search.sql';

const dialect = new PgDialect();

const render = (fragment: SQL) => {
  const { sql: text, params } = dialect.sqlToQuery(fragment);
  return { text: text.replace(/\s+/g, ' '), params };
};

const scope = {
  from: sql`"user_media_state" INNER JOIN "media_items" ON true`,
  where: sql`"user_media_state"."user_id" = ${'u1'}`,
};

describe('titleMatchLateral', () => {
  it('normalizes every name and the query in the database, never in JavaScript', () => {
    const { text, params } = render(
      titleMatchLateral(
        mediaItemNames,
        sql`NULL::int`,
        parseTitleSearchQuery('The Matrix'),
        'strong',
      ),
    );

    expect(text).toContain('title_norm(u.name) AS norm');
    expect(text).toContain('title_strip_article(normalized.norm) AS bare');
    expect(text).not.toContain('title_bare(u.name)');
    expect(text).toContain('(VALUES (true, title_norm($');
    expect(params).toContain('The Matrix');
  });

  it('adds the text without its trailing year as a second variant', () => {
    const { text, params } = render(
      titleMatchLateral(
        mediaItemNames,
        sql`2021`,
        parseTitleSearchQuery('dune 2021'),
        TitleSearchMode.STRONG,
      ),
    );

    expect(text).toContain('(false, title_norm($');
    expect(params).toEqual(expect.arrayContaining(['dune 2021', 'dune', 2021]));
  });

  it('counts a substring in a script without spaces as a word match', () => {
    const { text } = render(
      titleMatchLateral(
        mediaItemNames,
        sql`NULL::int`,
        parseTitleSearchQuery('千と千尋'),
        TitleSearchMode.STRONG,
      ),
    );

    expect(text).toContain(`OR n.norm LIKE '%' || v.norm || '%') THEN 2`);
  });

  it('picks the best name of a title by the same penalties the ranking uses', () => {
    const { text } = render(
      titleMatchLateral(
        mediaItemNames,
        sql`NULL::int`,
        parseTitleSearchQuery('matrix'),
        TitleSearchMode.ANY,
      ),
    );

    expect(text).toContain(
      `CASE WHEN article_stripped THEN ${TITLE_RANKING_WEIGHTS.ARTICLE_STRIPPED_PENALTY} ELSE 0 END`,
    );
    expect(text).toContain(`WHEN 4 THEN ${TITLE_RANKING_WEIGHTS.TIER_PENALTY[4]}`);
    expect(text).toMatch(/similarity DESC, matched_name LIMIT 1\)$/);
  });
});

describe('catalogTitleCandidates', () => {
  it('uses only the normalized expressions the indexes are built on', () => {
    const { text } = render(
      catalogTitleCandidates(parseTitleSearchQuery('the office'), TitleSearchMode.STRONG),
    );

    expect(text).toContain(`title_norm("media_items"."title") LIKE '%' || title_norm($`);
    expect(text).toContain(`title_norm("media_items"."title") LIKE '%' || title_bare($`);
    expect(text).not.toContain('ILIKE');
  });

  it('searches fuzzy candidates by trigram similarity', () => {
    const { text } = render(
      catalogTitleCandidates(parseTitleSearchQuery('interstelar'), TitleSearchMode.FUZZY),
    );

    expect(text).toContain(`title_norm("media_items"."title") % title_bare($`);
    expect(text).toContain(
      `<% title_norm(immutable_array_to_string("media_items"."alternative_titles", ' '))`,
    );
  });
});

describe('scopedTitleSearch', () => {
  const executorReturning = (...bests: (number | null)[]) => {
    const execute = jest.fn();
    for (const best of bests) execute.mockResolvedValueOnce([{ best }]);
    return { execute };
  };
  const search = (executor: { execute: jest.Mock }, text: string | undefined) =>
    scopedTitleSearch(executor as never, scope, text);
  const whereOf = (result: { where: SQL | undefined }) => render(result.where ?? sql``);

  it('keeps the list scope untouched when nothing is searched', async () => {
    const executor = executorReturning();

    const result = await search(executor, undefined);

    expect(result.where).toBe(scope.where);
    expect(result.effectiveSearch).toBeUndefined();
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('measures the best strong match inside the list and stops when it is confident', async () => {
    const executor = executorReturning(TITLE_RANKING_WEIGHTS.CONFIDENT_MATCH_SCORE + 1);

    const result = await search(executor, 'dune');
    const probe = render(executor.execute.mock.calls[0][0] as SQL);

    expect(executor.execute).toHaveBeenCalledTimes(1);
    expect(probe.text).toContain('SELECT max((SELECT (');
    expect(probe.text).toContain(
      'FROM "user_media_state" INNER JOIN "media_items" ON true WHERE "user_media_state"."user_id" = $',
    );
    expect(probe.params).toContain('u1');
    expect(result.effectiveSearch).toBe('dune');
    expect(whereOf(result).text).toContain(
      `title_norm("media_items"."title") LIKE '%' || title_norm($`,
    );
    expect(whereOf(result).text).not.toContain('n.bare % v.bare');
  });

  it('switches to the Ukrainian layout when the retyped text matches clearly better', async () => {
    const executor = executorReturning(null, 5);

    const result = await search(executor, 'Rhbr');

    expect(result.effectiveSearch).toBe('крик');
    expect(whereOf(result).params).toContain('крик');
    expect(whereOf(result).text).not.toContain('n.bare % v.bare');
  });

  it('keeps a weak typed match when the retyped text is not clearly better', async () => {
    const executor = executorReturning(3, 3.5);

    const result = await search(executor, 'dune');

    expect(executor.execute).toHaveBeenCalledTimes(2);
    expect(result.effectiveSearch).toBe('dune');
    expect(whereOf(result).text).not.toContain('n.bare % v.bare');
  });

  it('falls back to fuzzy matches close to the best one when nothing matches strongly', async () => {
    const executor = executorReturning(null, null, 4);

    const result = await search(executor, 'interstelar');

    expect(executor.execute).toHaveBeenCalledTimes(3);
    expect(result.effectiveSearch).toBe('interstelar');
    expect(whereOf(result).text).toContain('n.bare % v.bare');
    expect(whereOf(result).text).toContain(`>= ${4 - TITLE_RANKING_WEIGHTS.WEAK_MATCH_MAX_GAP}`);
  });

  it('matches nothing when not even a fuzzy match exists in the list', async () => {
    const result = await search(executorReturning(null, null, null), 'zzzqqq');

    expect(whereOf(result).text).toContain('false');
    expect(whereOf(result).text).not.toContain('Infinity');
  });

  it('never retypes a query that already has Cyrillic letters', async () => {
    const executor = executorReturning(null, 3);

    await search(executor, 'інтерстелар');

    expect(executor.execute).toHaveBeenCalledTimes(2);
    expect(render(executor.execute.mock.calls[1][0] as SQL).text).toContain('n.bare % v.bare');
  });

  it('matches nothing for a query made only of punctuation', async () => {
    const executor = executorReturning();

    expect(whereOf(await search(executor, '?!')).text).toContain('false');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('matches a short query by its start only, without measuring anything', async () => {
    const executor = executorReturning();

    const where = whereOf(await search(executor, 'ти'));

    expect(executor.execute).not.toHaveBeenCalled();
    expect(where.text).toContain(`n.norm LIKE v.norm || '%'`);
    expect(where.text).not.toContain('n.bare % v.bare');
  });

  it('compares alternative titles in fuzzy matches with an explicit threshold', async () => {
    const where = whereOf(await search(executorReturning(null, null, 2), 'interstelar'));

    expect(where.text).toContain('word_similarity(title_bare($');
    expect(where.text).toContain(') >= 0.3');
    expect(where.text).not.toContain('<%');
  });
});

describe('titleSearchRelevance and titleSearchOrder', () => {
  it('computes the relevance of the best name once and orders by that column, then by votes', () => {
    const aliased = titleSearchRelevance('dune');
    const relevance = render(aliased.sql).text;
    const [byRelevance, votes] = titleSearchOrder().map((part) => render(part).text);

    expect(relevance).toContain(`${TITLE_RANKING_WEIGHTS.NOTABILITY} * log(`);
    expect(relevance).toMatch(/::float8$/);
    expect(aliased.fieldAlias).toBe('search_relevance');
    expect(byRelevance).toBe('"search_relevance" DESC');
    expect(votes).toBe('"media_items"."vote_count" DESC NULLS LAST');
  });

  it('selects no relevance when nothing is searched', () => {
    expect(render(titleSearchRelevance(undefined).sql).text).toBe('NULL::float8');
  });
});

describe('toTitleMatch', () => {
  it('maps database columns, turning numeric strings into numbers', () => {
    expect(
      toTitleMatch({
        match_tier: '2' as unknown as number,
        year_matches: false,
        matched_whole_query: true,
        article_stripped: true,
        name_kind: '1' as unknown as number,
        has_extra_words: true,
        similarity: '0.42' as unknown as number,
        matched_name: 'Brighton Falls',
      }),
    ).toEqual({
      tier: 2,
      yearMatches: false,
      matchedWholeQuery: true,
      articleStripped: true,
      nameKind: 1,
      hasExtraWords: true,
      similarity: 0.42,
      matchedName: 'Brighton Falls',
    });
  });
});
