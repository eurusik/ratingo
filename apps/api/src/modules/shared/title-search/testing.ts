import { type TitleMatch, TitleMatchTier, TitleNameKind } from './domain';

export function titleMatchFixture(overrides: Partial<TitleMatch> = {}): TitleMatch {
  return {
    tier: TitleMatchTier.EXACT,
    yearMatches: false,
    matchedWholeQuery: true,
    articleStripped: false,
    nameKind: TitleNameKind.PRIMARY,
    hasExtraWords: false,
    similarity: 1,
    matchedName: null,
    ...overrides,
  };
}
