import { type SQL, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { parseTitleSearchQuery, TITLE_RANKING_WEIGHTS } from './domain';
import {
  catalogTitleCandidates,
  mediaItemNames,
  titleMatchLateral,
  resolveTitleSearch,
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

const resolveFilter = async (...args: Parameters<typeof resolveTitleSearch>) =>
  (await resolveTitleSearch(...args)).filter;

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

describe('resolveTitleSearch', () => {
  const executorFinding = (found: boolean) => ({
    execute: jest.fn().mockResolvedValue([{ found }]),
  });

  it('checks for strong matches in the same list first', async () => {
    const executor = executorFinding(true);

    const filter = render(await resolveFilter(executor as never, 'dune', scope));
    const check = render(executor.execute.mock.calls[0][0] as SQL);

    expect(check.text).toContain(
      'SELECT EXISTS (SELECT 1 FROM "user_media_state" INNER JOIN "media_items" ON true WHERE "user_media_state"."user_id" = $',
    );
    expect(check.params).toContain('u1');
    expect(filter.text).toContain(`title_norm("media_items"."title") LIKE '%' || title_norm($`);
    expect(filter.text).not.toContain('n.bare % v.bare');
  });

  it('falls back to fuzzy matches when nothing in the list matches strongly', async () => {
    const filter = render(
      await resolveFilter(executorFinding(false) as never, 'interstelar', scope),
    );

    expect(filter.text).toContain('n.bare % v.bare');
    expect(filter.text).toContain(`title_norm("media_items"."title") % title_bare($`);
  });

  it('retries a Latin query typed in the Ukrainian layout before falling back to fuzzy', async () => {
    const executor = {
      execute: jest
        .fn()
        .mockResolvedValueOnce([{ found: false }])
        .mockResolvedValueOnce([{ found: true }]),
    };

    const resolved = await resolveTitleSearch(executor as never, 'Rhbr', scope);

    expect(resolved.search).toBe('крик');
    expect(render(resolved.filter).params).toContain('крик');
    expect(render(resolved.filter).text).not.toContain('n.bare % v.bare');
  });

  it('keeps the typed query and looks for fuzzy matches when the retyped one finds nothing', async () => {
    const executor = { execute: jest.fn().mockResolvedValue([{ found: false }]) };

    const resolved = await resolveTitleSearch(executor as never, 'interstelar', scope);

    expect(executor.execute).toHaveBeenCalledTimes(2);
    expect(resolved.search).toBe('interstelar');
    expect(render(resolved.filter).text).toContain('n.bare % v.bare');
  });

  it('never retypes a query that already has Cyrillic letters', async () => {
    const executor = { execute: jest.fn().mockResolvedValue([{ found: false }]) };

    await resolveTitleSearch(executor as never, 'інтерстелар', scope);

    expect(executor.execute).toHaveBeenCalledTimes(1);
  });

  it('matches nothing for a query made only of punctuation', async () => {
    const executor = executorFinding(true);

    expect(render(await resolveFilter(executor as never, '?!', scope)).text).toBe('false');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('matches a short query by its start only, without asking for fuzzy matches', async () => {
    const executor = executorFinding(false);

    const filter = render(await resolveFilter(executor as never, 'ти', scope));

    expect(executor.execute).not.toHaveBeenCalled();
    expect(filter.text).toContain(`n.norm LIKE v.norm || '%'`);
    expect(filter.text).not.toContain('n.bare % v.bare');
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

describe('list fuzzy filter', () => {
  it('compares alternative titles with an explicit threshold, not the session setting', async () => {
    const executor = { execute: jest.fn().mockResolvedValue([{ found: false }]) };

    const filter = render(await resolveFilter(executor as never, 'interstelar', scope));

    expect(filter.text).toContain('word_similarity(title_bare($');
    expect(filter.text).toContain(') >= 0.3');
    expect(filter.text).not.toContain('<%');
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
