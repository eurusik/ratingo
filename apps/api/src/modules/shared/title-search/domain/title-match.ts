export const TitleMatchTier = {
  EXACT: 0,
  PREFIX: 1,
  WORD_PREFIX: 2,
  SUBSTRING: 3,
  PROVIDER: 4,
  FUZZY: 5,
} as const;

export type TitleMatchTier = (typeof TitleMatchTier)[keyof typeof TitleMatchTier];

export const TitleNameKind = {
  PRIMARY: 0,
  ALTERNATIVE: 1,
} as const;

export type TitleNameKind = (typeof TitleNameKind)[keyof typeof TitleNameKind];

export interface TitleMatch {
  tier: TitleMatchTier;
  yearMatches: boolean;
  matchedWholeQuery: boolean;
  articleStripped: boolean;
  nameKind: TitleNameKind;
  hasExtraWords: boolean;
  similarity: number;
  matchedName: string | null;
}

export interface RankedTitle {
  match: TitleMatch;
  isInCatalog: boolean;
  voteCount: number;
  popularity: number;
}

export const TITLE_RANKING_WEIGHTS = {
  NOTABILITY: 1.5,
  POPULARITY_AS_VOTES: 10,
  TIER_PENALTY: {
    [TitleMatchTier.EXACT]: 0,
    [TitleMatchTier.PREFIX]: 1,
    [TitleMatchTier.WORD_PREFIX]: 2,
    [TitleMatchTier.SUBSTRING]: 3,
    [TitleMatchTier.PROVIDER]: 1.5,
    [TitleMatchTier.FUZZY]: 5,
  },
  ARTICLE_STRIPPED_PENALTY: 0.25,
  ALTERNATIVE_NAME_PENALTY: 0.25,
  PARTIAL_ALTERNATIVE_NAME_PENALTY: 1,
  EXTRA_WORDS_PENALTY: 0.5,
  OTHER_YEAR_PENALTY: 1,
  YEAR_MATCH_BONUS: 3,
  FUZZY_SIMILARITY_BONUS: 2,
  IN_CATALOG_BONUS: 0.1,
  CONFIDENT_MATCH_SCORE: 4.5,
  RETYPED_QUERY_PENALTY: 1,
  WEAK_MATCH_MAX_GAP: 1.5,
} as const;

const W = TITLE_RANKING_WEIGHTS;

function notability(voteCount: number, popularity: number): number {
  const reach = Math.max(0, voteCount) + Math.max(0, popularity) * W.POPULARITY_AS_VOTES;
  return W.NOTABILITY * Math.log10(reach + 1);
}

function alternativeNamePenalty(match: TitleMatch): number {
  if (match.nameKind !== TitleNameKind.ALTERNATIVE) return 0;
  return match.tier === TitleMatchTier.EXACT
    ? W.ALTERNATIVE_NAME_PENALTY
    : W.PARTIAL_ALTERNATIVE_NAME_PENALTY;
}

function yearAdjustment(match: TitleMatch): number {
  if (match.yearMatches) return -W.YEAR_MATCH_BONUS;
  return match.matchedWholeQuery ? 0 : W.OTHER_YEAR_PENALTY;
}

function matchPenalty(match: TitleMatch): number {
  const fuzzyBonus =
    match.tier === TitleMatchTier.FUZZY ? match.similarity * W.FUZZY_SIMILARITY_BONUS : 0;
  return (
    W.TIER_PENALTY[match.tier] +
    (match.articleStripped ? W.ARTICLE_STRIPPED_PENALTY : 0) +
    alternativeNamePenalty(match) +
    (match.hasExtraWords ? W.EXTRA_WORDS_PENALTY : 0) +
    yearAdjustment(match) -
    fuzzyBonus
  );
}

export function relevanceScore(item: RankedTitle): number {
  return (
    notability(item.voteCount, item.popularity) -
    matchPenalty(item.match) +
    (item.isInCatalog ? W.IN_CATALOG_BONUS : 0)
  );
}

export function providerOnlyMatch(yearMatches: boolean): TitleMatch {
  return {
    tier: TitleMatchTier.PROVIDER,
    yearMatches,
    matchedWholeQuery: true,
    articleStripped: false,
    nameKind: TitleNameKind.PRIMARY,
    hasExtraWords: false,
    similarity: 0,
    matchedName: null,
  };
}

export function confirmedByProvider(match: TitleMatch): TitleMatch {
  return match.tier === TitleMatchTier.FUZZY ? { ...match, tier: TitleMatchTier.PROVIDER } : match;
}

export function isStrongMatch(match: TitleMatch): boolean {
  return match.tier <= TitleMatchTier.SUBSTRING;
}

export function hasConfidentMatch(items: readonly RankedTitle[]): boolean {
  return items.some(
    (item) => isStrongMatch(item.match) && relevanceScore(item) >= W.CONFIDENT_MATCH_SCORE,
  );
}

function bestStrongScore(items: readonly RankedTitle[]): number {
  return items
    .filter((item) => isStrongMatch(item.match))
    .reduce((best, item) => Math.max(best, relevanceScore(item)), Number.NEGATIVE_INFINITY);
}

export function prefersRetypedQuery(
  typed: readonly RankedTitle[],
  retyped: readonly RankedTitle[],
): boolean {
  const typedBest = typed.reduce(
    (best, item) => Math.max(best, relevanceScore(item)),
    Number.NEGATIVE_INFINITY,
  );
  return bestStrongScore(retyped) - W.RETYPED_QUERY_PENALTY > typedBest;
}

export function compareRankedTitles(a: RankedTitle, b: RankedTitle): number {
  return (
    relevanceScore(b) - relevanceScore(a) ||
    b.voteCount - a.voteCount ||
    b.popularity - a.popularity
  );
}

export function rankTitles<T extends RankedTitle>(items: readonly T[]): T[] {
  const bestStrong = bestStrongScore(items);
  const meaningful = items.filter(
    (item) => item.match.tier !== TitleMatchTier.FUZZY || relevanceScore(item) > bestStrong,
  );
  const best = meaningful.reduce(
    (top, item) => Math.max(top, relevanceScore(item)),
    Number.NEGATIVE_INFINITY,
  );
  const closeEnough = meaningful.filter(
    (item) => isStrongMatch(item.match) || relevanceScore(item) >= best - W.WEAK_MATCH_MAX_GAP,
  );
  return closeEnough.sort(compareRankedTitles);
}
