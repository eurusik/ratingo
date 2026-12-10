import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { UK_WIKIPEDIA_DEFAULT_URL } from '@/config/wikimedia.config';
import {
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
  type WikiBiographyLookup,
  type WikiNoArticleReason,
} from '@/modules/people/domain/ports/wiki-biography.port';

import { type WikidataEntitiesResponse, type WikipediaSummaryResponse } from './wikimedia.types';

export const UKWIKI_SITE = 'ukwiki';

const WIKIDATA_NO_SUCH_ENTITY = 'no-such-entity';
const WIKIPEDIA_ARTICLE_TYPE = 'standard';
const COMBINING_ACUTE_ACCENT = /́/g;
const UK_WIKIPEDIA_HOST = new URL(UK_WIKIPEDIA_DEFAULT_URL).hostname;

export interface UkwikiArticle {
  title: string;
  articleUrl: string;
}

export type UkwikiArticleResolution =
  | { status: typeof WIKI_BIOGRAPHY_LOOKUP.FOUND; article: UkwikiArticle }
  | { status: typeof WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE; reason: WikiNoArticleReason };

export function noArticle(reason: WikiNoArticleReason): {
  status: typeof WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE;
  reason: WikiNoArticleReason;
} {
  return { status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE, reason };
}

export function ukwikiArticleOf(response: WikidataEntitiesResponse): UkwikiArticleResolution {
  if (response.error !== undefined) {
    if (response.error.code === WIKIDATA_NO_SUCH_ENTITY) {
      return noArticle(WIKI_NO_ARTICLE_REASON.NO_ENTITY);
    }
    throw new ExternalApiException(
      ErrorCode.EXTERNAL_API_ERROR,
      `Wikidata: ${response.error.code ?? 'unknown error'}`,
    );
  }
  const entity = Object.values(response.entities ?? {}).find((value) => value !== undefined);
  if (entity === undefined) {
    throw new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, 'Wikidata: no entities');
  }
  if (entity.missing !== undefined) {
    return noArticle(WIKI_NO_ARTICLE_REASON.NO_ENTITY);
  }
  const sitelink = entity.sitelinks?.[UKWIKI_SITE];
  const title = sitelink?.title?.trim();
  const articleUrl = ukWikipediaUrlOf(sitelink?.url);
  if (!title || articleUrl === null) {
    return noArticle(WIKI_NO_ARTICLE_REASON.NO_SITELINK);
  }
  return { status: WIKI_BIOGRAPHY_LOOKUP.FOUND, article: { title, articleUrl } };
}

export function introLookupOf(
  summary: WikipediaSummaryResponse,
  article: UkwikiArticle,
): WikiBiographyLookup {
  if (summary.type !== WIKIPEDIA_ARTICLE_TYPE) {
    return noArticle(WIKI_NO_ARTICLE_REASON.NOT_AN_ARTICLE);
  }
  const intro = plainIntroOf(summary.extract);
  if (intro === null) {
    return noArticle(WIKI_NO_ARTICLE_REASON.EMPTY_INTRO);
  }
  return {
    status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
    intro,
    articleUrl: ukWikipediaUrlOf(summary.content_urls?.desktop?.page) ?? article.articleUrl,
  };
}

function plainIntroOf(extract: string | undefined): string | null {
  const intro = extract?.replace(COMBINING_ACUTE_ACCENT, '').trim();
  return intro ? intro : null;
}

function ukWikipediaUrlOf(value: string | undefined): string | null {
  if (value === undefined) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === UK_WIKIPEDIA_HOST ? url.toString() : null;
  } catch {
    return null;
  }
}
