import * as fc from 'fast-check';

import {
  compareRankedTitles,
  hasConfidentMatch,
  prefersRetypedQuery,
  isStrongMatch,
  rankTitles,
  type RankedTitle,
  relevanceScore,
  TITLE_RANKING_WEIGHTS,
  TitleMatchTier,
  TitleNameKind,
} from './title-match';

const tiers = Object.values(TitleMatchTier);

const rankedTitle = (tier = fc.constantFrom(...tiers)): fc.Arbitrary<RankedTitle> =>
  fc.record({
    match: fc.record({
      tier,
      yearMatches: fc.boolean(),
      matchedWholeQuery: fc.boolean(),
      articleStripped: fc.boolean(),
      nameKind: fc.constantFrom(TitleNameKind.PRIMARY, TitleNameKind.ALTERNATIVE),
      hasExtraWords: fc.boolean(),
      similarity: fc.double({ min: 0, max: 1, noNaN: true }),
      matchedName: fc.option(fc.string(), { nil: null }),
    }),
    isInCatalog: fc.boolean(),
    voteCount: fc.nat({ max: 100_000 }),
    popularity: fc.double({ min: 0, max: 1000, noNaN: true }),
  });

const strongTiers = [
  TitleMatchTier.EXACT,
  TitleMatchTier.PREFIX,
  TitleMatchTier.WORD_PREFIX,
  TitleMatchTier.SUBSTRING,
];

describe('title ranking (property-based)', () => {
  it('orders any two titles consistently in both directions', () => {
    fc.assert(
      fc.property(rankedTitle(), rankedTitle(), (a, b) => {
        expect(Math.sign(compareRankedTitles(a, b))).toBe(-Math.sign(compareRankedTitles(b, a)));
        expect(compareRankedTitles(a, a)).toBe(0);
      }),
    );
  });

  it('is transitive, so sorting gives one stable order', () => {
    fc.assert(
      fc.property(rankedTitle(), rankedTitle(), rankedTitle(), (a, b, c) => {
        fc.pre(compareRankedTitles(a, b) <= 0 && compareRankedTitles(b, c) <= 0);
        expect(compareRankedTitles(a, c)).toBeLessThanOrEqual(0);
      }),
    );
  });

  it('never ranks a title lower for having more votes', () => {
    fc.assert(
      fc.property(rankedTitle(), fc.nat({ max: 100_000 }), (title, extraVotes) => {
        const better = { ...title, voteCount: title.voteCount + extraVotes };
        expect(compareRankedTitles(better, title)).toBeLessThanOrEqual(0);
      }),
    );
  });

  it('puts the stronger match first when everything else is equal', () => {
    fc.assert(
      fc.property(
        rankedTitle(),
        fc.constantFrom(...strongTiers),
        fc.constantFrom(...strongTiers),
        (title, first, second) => {
          fc.pre(first < second);
          const a = { ...title, match: { ...title.match, tier: first } };
          const b = { ...title, match: { ...title.match, tier: second } };
          expect(compareRankedTitles(a, b)).toBeLessThan(0);
        },
      ),
    );
  });

  it('lifts the title from the year the viewer typed', () => {
    fc.assert(
      fc.property(rankedTitle(), (title) => {
        const other = {
          ...title,
          match: { ...title.match, yearMatches: false, matchedWholeQuery: false },
        };
        const sameYear = { ...title, match: { ...title.match, yearMatches: true } };
        expect(relevanceScore(sameYear) - relevanceScore(other)).toBeCloseTo(
          TITLE_RANKING_WEIGHTS.YEAR_MATCH_BONUS + TITLE_RANKING_WEIGHTS.OTHER_YEAR_PENALTY,
        );
      }),
    );
  });

  it('never shows a fuzzy match below a strong one', () => {
    fc.assert(
      fc.property(fc.array(rankedTitle(), { maxLength: 30 }), (items) => {
        const ranked = rankTitles(items);
        const firstStrong = ranked.findIndex((item) => isStrongMatch(item.match));
        const afterFirstStrong = firstStrong === -1 ? [] : ranked.slice(firstStrong);

        expect(afterFirstStrong.filter((item) => item.match.tier === TitleMatchTier.FUZZY)).toEqual(
          [],
        );
        ranked.slice(1).forEach((item, index) => {
          expect(compareRankedTitles(ranked[index], item)).toBeLessThanOrEqual(0);
        });
      }),
    );
  });

  it('keeps every strong match and drops only weak ones far below the best result', () => {
    fc.assert(
      fc.property(fc.array(rankedTitle(), { maxLength: 30 }), (items) => {
        const ranked = rankTitles(items);
        const best = Math.max(...ranked.map((item) => relevanceScore(item)));
        const dropped = items.filter((item) => !ranked.includes(item));

        expect(ranked.filter((item) => isStrongMatch(item.match))).toHaveLength(
          items.filter((item) => isStrongMatch(item.match)).length,
        );
        expect(
          dropped.filter(
            (item) =>
              isStrongMatch(item.match) ||
              (item.match.tier === TitleMatchTier.PROVIDER &&
                relevanceScore(item) >= best - TITLE_RANKING_WEIGHTS.WEAK_MATCH_MAX_GAP),
          ),
        ).toEqual([]);
      }),
    );
  });

  it('keeps the best weak match when nothing else was found', () => {
    fc.assert(
      fc.property(
        fc.array(rankedTitle(fc.constantFrom(TitleMatchTier.FUZZY, TitleMatchTier.PROVIDER)), {
          minLength: 1,
          maxLength: 10,
        }),
        (items) => {
          const ranked = rankTitles(items);
          const best = Math.max(...items.map((item) => relevanceScore(item)));
          expect(relevanceScore(ranked[0])).toBe(best);
        },
      ),
    );
  });

  it('keeps a title found only by the metadata provider when it is about as relevant as the best one', () => {
    fc.assert(
      fc.property(
        fc.array(rankedTitle(fc.constantFrom(...strongTiers)), { minLength: 1, maxLength: 5 }),
        rankedTitle(fc.constant(TitleMatchTier.PROVIDER)),
        (strong, provider) => {
          const best = Math.max(...[provider, ...strong].map((item) => relevanceScore(item)));
          fc.pre(relevanceScore(provider) >= best - TITLE_RANKING_WEIGHTS.WEAK_MATCH_MAX_GAP);
          expect(rankTitles([provider, ...strong])).toContain(provider);
        },
      ),
    );
  });
});

describe('retyped query (property-based)', () => {
  it('never prefers a retyped query without a strong match', () => {
    fc.assert(
      fc.property(
        fc.array(rankedTitle()),
        fc.array(rankedTitle(fc.constant(TitleMatchTier.FUZZY))),
        (typed, retyped) => {
          expect(prefersRetypedQuery(typed, retyped)).toBe(false);
        },
      ),
    );
  });

  it('prefers any strong retyped match when the typed query found nothing', () => {
    fc.assert(
      fc.property(
        fc.array(rankedTitle(fc.constantFrom(...strongTiers)), { minLength: 1 }),
        (retyped) => {
          expect(prefersRetypedQuery([], retyped)).toBe(true);
        },
      ),
    );
  });

  it('keeps the typed query when neither text found anything', () => {
    expect(prefersRetypedQuery([], [])).toBe(false);
  });

  it('keeps the typed query once it has a confident match that the retyped one does not beat', () => {
    fc.assert(
      fc.property(rankedTitle(fc.constant(TitleMatchTier.EXACT)), (title) => {
        const famous = { ...title, voteCount: 50_000, popularity: 100 };
        expect(hasConfidentMatch([famous])).toBe(true);
        expect(prefersRetypedQuery([famous], [famous])).toBe(false);
      }),
    );
  });
});

describe('title ranking', () => {
  const title = (
    tier: TitleMatchTier,
    voteCount: number,
    overrides: Partial<RankedTitle['match']> = {},
  ): RankedTitle => ({
    match: {
      tier,
      yearMatches: false,
      matchedWholeQuery: true,
      articleStripped: false,
      nameKind: TitleNameKind.PRIMARY,
      hasExtraWords: false,
      similarity: 0,
      matchedName: null,
      ...overrides,
    },
    isInCatalog: true,
    voteCount,
    popularity: 0,
  });

  it('puts a famous film ahead of an obscure title with the same exact name', () => {
    const theMatrix = title(TitleMatchTier.EXACT, 27_240, { articleStripped: true });
    const obscureMatrix = title(TitleMatchTier.EXACT, 40);

    expect(rankTitles([obscureMatrix, theMatrix])).toEqual([theMatrix, obscureMatrix]);
  });

  it('keeps an exact series name ahead of a better known film that only starts with it', () => {
    const sherlockSeries = title(TitleMatchTier.EXACT, 6_335);
    const sherlockHolmes = title(TitleMatchTier.PREFIX, 14_701, { hasExtraWords: true });

    expect(rankTitles([sherlockHolmes, sherlockSeries])).toEqual([sherlockSeries, sherlockHolmes]);
  });

  it('shows a famous near spelling over an obscure exact name', () => {
    const interstellar = title(TitleMatchTier.FUZZY, 38_664, { similarity: 0.79 });
    const obscureExact = title(TitleMatchTier.EXACT, 3);

    expect(rankTitles([obscureExact, interstellar])).toEqual([interstellar, obscureExact]);
  });

  it('puts a title found by its own name above a better known one found inside an alternative name', () => {
    const gravityFalls = title(TitleMatchTier.WORD_PREFIX, 3_330, { hasExtraWords: true });
    const bumblebee = title(TitleMatchTier.WORD_PREFIX, 7_500, {
      hasExtraWords: true,
      nameKind: TitleNameKind.ALTERNATIVE,
    });

    expect(rankTitles([bumblebee, gravityFalls])).toEqual([gravityFalls, bumblebee]);
  });

  it('keeps the small penalty for an exact alternative name such as an English title', () => {
    const amelie = title(TitleMatchTier.EXACT, 12_127, { nameKind: TitleNameKind.ALTERNATIVE });
    const obscureAmelie = title(TitleMatchTier.EXACT, 30);

    expect(rankTitles([obscureAmelie, amelie])).toEqual([amelie, obscureAmelie]);
  });

  it('retypes "jasc" as "офіс" when only obscure titles start with jasc', () => {
    const obscureJascha = title(TitleMatchTier.PREFIX, 2, { hasExtraWords: true });
    const theOffice = title(TitleMatchTier.EXACT, 4_893);

    expect(hasConfidentMatch([obscureJascha])).toBe(false);
    expect(prefersRetypedQuery([obscureJascha], [theOffice])).toBe(true);
  });

  it('drops obscure titles that only the metadata provider tied to the query', () => {
    const titanic = title(TitleMatchTier.EXACT, 26_674);
    const nightToRemember = title(TitleMatchTier.PROVIDER, 472);

    expect(rankTitles([nightToRemember, titanic])).toEqual([titanic]);
  });

  it('keeps a famous title that only the metadata provider found', () => {
    const spiritedAway = title(TitleMatchTier.PROVIDER, 19_403);
    const obscureSpirited = title(TitleMatchTier.WORD_PREFIX, 22, { hasExtraWords: true });

    expect(rankTitles([obscureSpirited, spiritedAway])[0]).toBe(spiritedAway);
  });

  it('drops a fuzzy neighbour of a strong match', () => {
    const joker = title(TitleMatchTier.EXACT, 27_417);
    const joe = title(TitleMatchTier.FUZZY, 1_010, { similarity: 0.38 });

    expect(rankTitles([joe, joker])).toEqual([joker]);
  });
});
