import { HttpStatus, Inject, Injectable } from '@nestjs/common';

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
import { WikiLookupDeadlineError } from '@/modules/people/domain/errors/wiki-lookup-deadline.error';
import {
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
  type IWikiBiographyPort,
  type WikiBiographyLookup,
  type WikiLookupRequest,
} from '@/modules/people/domain/ports/wiki-biography.port';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE, type PersonFetchMode } from '@/modules/shared/contracts';

import { type WikidataEntitiesResponse, type WikipediaSummaryResponse } from './wikimedia.types';
import { UKWIKI_SITE, introLookupOf, noArticle, ukwikiArticleOf } from './wikipedia-intro.mapper';

const WIKIMEDIA_INTERACTIVE_CALL_MS = 1_500;

const WIKIMEDIA_BACKGROUND_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 2,
  baseDelayMs: 500,
  maxTotalTimeMs: 15_000,
  timeoutMs: 8_000,
};

const WIKIMEDIA_INTERACTIVE_RETRY_CONFIG: Partial<RetryConfig> = {
  maxRetries: 0,
  maxTotalTimeMs: WIKIMEDIA_INTERACTIVE_CALL_MS,
  timeoutMs: WIKIMEDIA_INTERACTIVE_CALL_MS,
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

  constructor(
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async findUkrainianIntro(
    wikidataId: string,
    request: WikiLookupRequest,
  ): Promise<WikiBiographyLookup> {
    const entities = await this.getJson<WikidataEntitiesResponse>(
      wikidataSitelinkUrl(wikidataId),
      wikidataId,
      request,
    );
    if (entities === null) {
      return noArticle(WIKI_NO_ARTICLE_REASON.NO_ENTITY);
    }
    const resolution = ukwikiArticleOf(entities);
    if (resolution.status === WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE) {
      return resolution;
    }
    const summary = await this.getJson<WikipediaSummaryResponse>(
      wikipediaSummaryUrl(resolution.article.title),
      wikidataId,
      request,
    );
    return summary === null
      ? noArticle(WIKI_NO_ARTICLE_REASON.ARTICLE_MISSING)
      : introLookupOf(summary, resolution.article);
  }

  private async getJson<T>(
    url: string,
    wikidataId: string,
    request: WikiLookupRequest,
  ): Promise<T | null> {
    const host = new URL(url).hostname;
    const result = await this.httpClientFor(wikidataId, request).get<T>(url, WIKIMEDIA_HEADERS);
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
    if (statusCode === HttpStatus.REQUEST_TIMEOUT && request.deadline !== null) {
      throw new WikiLookupDeadlineError(wikidataId);
    }
    throw wikimediaError(result.error?.message ?? 'request failed', host, statusCode);
  }

  private httpClientFor(wikidataId: string, request: WikiLookupRequest): ResilientHttpClient {
    if (request.deadline === null) {
      return this.httpClients[request.mode];
    }
    const timeLeftMs = request.deadline.getTime() - this.clock.now().getTime();
    if (timeLeftMs <= 0) {
      throw new WikiLookupDeadlineError(wikidataId);
    }
    const timeoutMs = Math.min(timeLeftMs, WIKIMEDIA_INTERACTIVE_CALL_MS);
    return new ResilientHttpClient({ maxRetries: 0, timeoutMs, maxTotalTimeMs: timeoutMs });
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
