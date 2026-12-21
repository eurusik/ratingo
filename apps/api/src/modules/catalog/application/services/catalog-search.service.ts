import { Inject, Injectable, Logger } from '@nestjs/common';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import { toError } from '@/common/utils/error.utils';
import { SEARCH_CONFIG } from '@/modules/catalog/domain/constants/catalog.constants';
import { type LocalSearchResult } from '@/modules/catalog/domain/models/search-result.model';
import {
  type IMediaMetadataPort,
  MEDIA_METADATA_PORT,
  type MetadataSearchResult,
} from '@/modules/catalog/domain/ports/media-metadata.port';
import {
  type ITitleMatchPort,
  TITLE_MATCH_PORT,
} from '@/modules/catalog/domain/ports/title-match.port';
import {
  type IMediaRepository,
  MEDIA_REPOSITORY,
  type MediaWithTmdbId,
} from '@/modules/catalog/domain/repositories/media.repository.interface';
import {
  type HybridSearchResult,
  type LocalSearchResultItem,
  SEARCH_SOURCE,
  type SearchResultItem,
  type TmdbSearchResultItem,
} from '@/modules/catalog/domain/types/search.types';
import {
  confirmedByProvider,
  hasConfidentMatch,
  prefersRetypedQuery,
  parseTitleSearchQuery,
  providerOnlyMatch,
  rankTitles,
  retypedQuery,
  type TitleMatch,
  type TitleSearchQuery,
} from '@/modules/shared/title-search/domain';

const mediaKey = (type: string, tmdbId: number) => `${type}:${tmdbId}`;

function yearOf(date: Date | string | null): number | null {
  if (!date) return null;
  const year = new Date(date).getUTCFullYear();
  return Number.isNaN(year) ? null : year;
}

interface RankedEntry {
  item: SearchResultItem;
  match: TitleMatch;
  isInCatalog: boolean;
  voteCount: number;
  popularity: number;
}

@Injectable()
export class CatalogSearchService {
  private readonly logger = new Logger(CatalogSearchService.name);

  constructor(
    @Inject(MEDIA_REPOSITORY)
    private readonly mediaRepository: IMediaRepository,
    @Inject(MEDIA_METADATA_PORT)
    private readonly metadataPort: IMediaMetadataPort,
    @Inject(TITLE_MATCH_PORT)
    private readonly titleMatchPort: ITitleMatchPort,
  ) {}

  async search(rawQuery: string): Promise<HybridSearchResult> {
    const query = parseTitleSearchQuery(rawQuery);
    if (!query.hasSearchableText || query.text.length < SEARCH_CONFIG.MIN_QUERY_LENGTH) {
      return { query: rawQuery, searchedAs: null, results: [] };
    }

    try {
      const ranked = await this.rankedResults(query);
      const retyped = await this.retypedResultsIfBetter(query, ranked);
      const chosen = retyped ?? ranked;
      return {
        query: rawQuery,
        searchedAs: retyped ? query.layoutText : null,
        results: chosen.slice(0, SEARCH_CONFIG.MERGED_RESULTS_LIMIT).map((entry) => entry.item),
      };
    } catch (error) {
      const err = toError(error);
      this.logger.error(
        {
          message: 'catalog.search.failed',
          queryLength: rawQuery.length,
          error_message: err.message,
        },
        err.stack,
      );
      return { query: rawQuery, searchedAs: null, results: [] };
    }
  }

  private async retypedResultsIfBetter(
    query: TitleSearchQuery,
    ranked: RankedEntry[],
  ): Promise<RankedEntry[] | null> {
    const retypedSearch = retypedQuery(query);
    if (retypedSearch === null || hasConfidentMatch(ranked)) return null;
    try {
      const retyped = await this.rankedResults(retypedSearch);
      return prefersRetypedQuery(ranked, retyped) ? retyped : null;
    } catch (error) {
      const err = toError(error);
      this.logger.warn({
        message: 'catalog.search.retyped_failed',
        reason: 'retyped query search threw, keeping the typed results',
        queryLength: query.text.length,
        error_message: err.message,
      });
      return null;
    }
  }

  private async rankedResults(query: TitleSearchQuery): Promise<RankedEntry[]> {
    const [localResults, providerResults] = await Promise.all([
      this.searchLocalOrEmpty(query),
      this.searchProviderOrEmpty(query),
    ]);
    const providerKeys = new Set(
      providerResults.map((result) => mediaKey(result.type, result.externalIds.tmdbId)),
    );
    const local = localResults.map((result) =>
      this.toLocalEntry(result, providerKeys.has(mediaKey(result.type, result.tmdbId))),
    );
    const localKeys = new Set(localResults.map((result) => mediaKey(result.type, result.tmdbId)));
    const providerOnly = providerResults.filter(
      (result) => !localKeys.has(mediaKey(result.type, result.externalIds.tmdbId)),
    );
    const tmdb = await this.toProviderEntries(query, providerOnly);
    return rankTitles([...local, ...tmdb]);
  }

  private toLocalEntry(result: LocalSearchResult, foundByProvider: boolean): RankedEntry {
    const match = foundByProvider ? confirmedByProvider(result.match) : result.match;
    const item: LocalSearchResultItem = {
      source: SEARCH_SOURCE.LOCAL,
      type: result.type,
      id: result.id,
      slug: result.slug,
      tmdbId: result.tmdbId,
      title: result.title,
      originalTitle: result.originalTitle,
      englishTitle: result.englishTitle,
      alternativeTitles: result.alternativeTitles,
      year: yearOf(result.releaseDate),
      posterPath: result.posterPath,
      rating: result.rating ?? 0,
      match,
    };
    return {
      item,
      match,
      isInCatalog: true,
      voteCount: result.voteCount,
      popularity: result.popularity,
    };
  }

  private async toProviderEntries(
    query: TitleSearchQuery,
    results: MetadataSearchResult[],
  ): Promise<RankedEntry[]> {
    if (results.length === 0) return [];
    const [imported, matches] = await Promise.all([
      this.findImportedOrEmpty(results),
      this.classifyOrEmpty(query, results),
    ]);
    const importedKeys = new Set(
      imported
        .filter((item) => item.ingestionStatus === IngestionStatus.READY)
        .map((item) => mediaKey(item.type, item.tmdbId)),
    );
    const altTitlesByKey = new Map(
      imported
        .filter((item) => item.alternativeTitles?.length)
        .map((item) => [mediaKey(item.type, item.tmdbId), item.alternativeTitles!]),
    );

    return results.map((result) => {
      const key = mediaKey(result.type, result.externalIds.tmdbId);
      const year = yearOf(result.releaseDate);
      const isImported = importedKeys.has(key);
      const classified = matches.get(key);
      const match = classified
        ? confirmedByProvider(classified)
        : providerOnlyMatch(query.year !== null && year === query.year);
      const item: TmdbSearchResultItem = {
        source: SEARCH_SOURCE.TMDB,
        type: result.type,
        tmdbId: result.externalIds.tmdbId,
        title: result.title,
        originalTitle: result.originalTitle,
        year,
        posterPath: result.posterPath,
        rating: result.rating || 0,
        isImported,
        alternativeTitles: altTitlesByKey.get(key) ?? null,
        match,
      };
      return {
        item,
        match,
        isInCatalog: isImported,
        voteCount: result.voteCount,
        popularity: result.popularity,
      };
    });
  }

  private async findImportedOrEmpty(results: MetadataSearchResult[]): Promise<MediaWithTmdbId[]> {
    try {
      return await this.mediaRepository.findManyByTmdbIds(
        results.map((result) => result.externalIds.tmdbId),
      );
    } catch (error) {
      if (!(error instanceof DatabaseException)) throw error;
      this.logger.warn({
        message: 'catalog.search.imported_lookup_failed',
        candidates: results.length,
        error_message: error.message,
      });
      return [];
    }
  }

  private async classifyOrEmpty(
    query: TitleSearchQuery,
    results: MetadataSearchResult[],
  ): Promise<Map<string, TitleMatch>> {
    try {
      return await this.titleMatchPort.classify(
        query,
        results.map((result) => ({
          key: mediaKey(result.type, result.externalIds.tmdbId),
          title: result.title,
          originalTitle: result.originalTitle,
          releaseYear: yearOf(result.releaseDate),
        })),
      );
    } catch (error) {
      if (error instanceof DatabaseException) return new Map();
      throw error;
    }
  }

  private async searchProviderOrEmpty(query: TitleSearchQuery): Promise<MetadataSearchResult[]> {
    try {
      return await this.metadataPort.searchMulti(query.yearlessText ?? query.text, 1);
    } catch (error) {
      const err = toError(error);
      this.logger.warn({
        message: 'catalog.search.provider_failed',
        queryLength: query.text.length,
        error_message: err.message,
      });
      return [];
    }
  }

  private async searchLocalOrEmpty(query: TitleSearchQuery): Promise<LocalSearchResult[]> {
    try {
      return await this.mediaRepository.search(query, SEARCH_CONFIG.RESULTS_LIMIT);
    } catch (error) {
      if (error instanceof DatabaseException) return [];
      throw error;
    }
  }
}
