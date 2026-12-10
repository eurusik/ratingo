import { type PersonFetchMode } from '@/modules/shared/contracts';

export const WIKI_BIOGRAPHY_LOOKUP = {
  FOUND: 'found',
  NO_ARTICLE: 'no_article',
} as const;

export const WIKI_NO_ARTICLE_REASON = {
  NO_ENTITY: 'no_entity',
  NO_SITELINK: 'no_sitelink',
  ARTICLE_MISSING: 'article_missing',
  NOT_AN_ARTICLE: 'not_an_article',
  EMPTY_INTRO: 'empty_intro',
} as const;

export type WikiNoArticleReason =
  (typeof WIKI_NO_ARTICLE_REASON)[keyof typeof WIKI_NO_ARTICLE_REASON];

export type WikiBiographyLookup =
  | { status: typeof WIKI_BIOGRAPHY_LOOKUP.FOUND; intro: string; articleUrl: string }
  | { status: typeof WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE; reason: WikiNoArticleReason };

export interface WikiLookupRequest {
  mode: PersonFetchMode;
  deadline: Date | null;
}

export interface IWikiBiographyPort {
  findUkrainianIntro(wikidataId: string, request: WikiLookupRequest): Promise<WikiBiographyLookup>;
}

export const WIKI_BIOGRAPHY_PORT = Symbol('WIKI_BIOGRAPHY_PORT');
