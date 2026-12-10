import { HttpStatus, Injectable } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import {
  HttpError,
  ResilientHttpClient,
  type RetryConfig,
} from '@/common/http/resilient-http.client';
import {
  UK_WIKIPEDIA_DEFAULT_URL,
  WIKIDATA_DEFAULT_API_URL,
  WIKIMEDIA_USER_AGENT,
} from '@/config/wikimedia.config';
import {
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
  type IWikiBiographyPort,
  type WikiBiographyLookup,
} from '@/modules/people/domain/ports/wiki-biography.port';
import { PERSON_FETCH_MODE, type PersonFetchMode } from '@/modules/shared/contracts';

import { type WikidataEntitiesResponse, type WikipediaSummaryResponse } from './wikimedia.types';
import { UKWIKI_SITE, introLookupOf, noArticle, ukwikiArticleOf } from './wikipedia-intro.mapper';

const WIKIMEDIA_BACKGROUND_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 2,
  baseDelayMs: 500,
  maxTotalTimeMs: 15_000,
  timeoutMs: 8_000,
};

const WIKIMEDIA_INTERACTIVE_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 0,
  maxTotalTimeMs: 1_500,
  timeoutMs: 1_500,
};

const WIKIMEDIA_HEADERS = {
  'User-Agent': WIKIMEDIA_USER_AGENT,
  Accept: 'application/json',
};

@Injectable()
export class WikipediaBiographyAdapter implements IWikiBiographyPort {
  private readonly httpClients: Record<PersonFetchMode, ResilientHttpClient> = {
    [PERSON_FETCH_MODE.BACKGROUND]: new ResilientHttpClient(WIKIMEDIA_BACKGROUND_RETRY_CONFIG),
    [PERSON_FETCH_MODE.INTERACTIVE]: new ResilientHttpClient(WIKIMEDIA_INTERACTIVE_RETRY_CONFIG),
  };

  async findUkrainianIntro(
    wikidataId: string,
    mode: PersonFetchMode,
  ): Promise<WikiBiographyLookup> {
    const httpClient = this.httpClients[mode];
    const entities = await this.getJson<WikidataEntitiesResponse>(
      httpClient,
      wikidataSitelinkUrl(wikidataId),
    );
    if (entities === null) {
      return noArticle(WIKI_NO_ARTICLE_REASON.NO_ENTITY);
    }
    const resolution = ukwikiArticleOf(entities);
    if (resolution.status === WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE) {
      return resolution;
    }
    const summary = await this.getJson<WikipediaSummaryResponse>(
      httpClient,
      wikipediaSummaryUrl(resolution.article.title),
    );
    return summary === null
      ? noArticle(WIKI_NO_ARTICLE_REASON.ARTICLE_MISSING)
      : introLookupOf(summary, resolution.article);
  }

  private async getJson<T>(httpClient: ResilientHttpClient, url: string): Promise<T | null> {
    const host = new URL(url).hostname;
    const result = await httpClient.get<T>(url, WIKIMEDIA_HEADERS);
    if (result.success) {
      if (result.data !== null) {
        return result.data;
      }
      throw wikimediaError('empty response', host);
    }
    const statusCode = result.error instanceof HttpError ? result.error.status : undefined;
    if (statusCode === HttpStatus.NOT_FOUND) {
      return null;
    }
    throw wikimediaError(result.error?.message ?? 'request failed', host, statusCode);
  }
}

function wikimediaError(reason: string, host: string, statusCode?: number): ExternalApiException {
  return new ExternalApiException(ErrorCode.EXTERNAL_API_ERROR, `Wikimedia: ${reason}`, {
    statusCode,
    host,
  });
}

function wikidataSitelinkUrl(wikidataId: string): string {
  const query = new URLSearchParams({
    action: 'wbgetentities',
    ids: wikidataId,
    props: 'sitelinks/urls',
    sitefilter: UKWIKI_SITE,
    format: 'json',
  });
  return `${WIKIDATA_DEFAULT_API_URL}?${query.toString()}`;
}

function wikipediaSummaryUrl(title: string): string {
  return `${UK_WIKIPEDIA_DEFAULT_URL}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}
