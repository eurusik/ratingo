import { ImageMapper } from '@/common/mappers/image.mapper';
import {
  type HybridSearchResult,
  type LocalSearchResultItem,
  SEARCH_SOURCE,
  type SearchResultItem,
  type TmdbSearchResultItem,
} from '@/modules/catalog/domain/types/search.types';
import { TitleNameKind } from '@/modules/shared/title-search';

import { type SearchItemDto, type SearchResponseDto } from '../dtos/search.dto';

const LATIN_SCRIPT = /[a-zÀ-ɏ]/i;

/**
 * Maps domain search results to presentation DTOs.
 */
export class SearchMapper {
  static toResponseDto(result: HybridSearchResult): SearchResponseDto {
    const results = result.results.map((item) => SearchMapper.toItemDto(item));
    return {
      query: result.query,
      searchedAs: result.searchedAs,
      results,
      local: results.filter((item) => item.source === SEARCH_SOURCE.LOCAL),
      tmdb: results.filter((item) => item.source === SEARCH_SOURCE.TMDB),
    };
  }

  private static toItemDto(item: SearchResultItem): SearchItemDto {
    return item.source === SEARCH_SOURCE.LOCAL
      ? SearchMapper.toLocalItemDto(item)
      : SearchMapper.toTmdbItemDto(item);
  }

  private static toLocalItemDto(item: LocalSearchResultItem): SearchItemDto {
    return {
      source: item.source,
      type: item.type,
      id: item.id,
      mediaItemId: item.id,
      slug: item.slug,
      tmdbId: item.tmdbId,
      title: item.title,
      originalTitle: item.originalTitle,
      englishTitle: item.englishTitle,
      year: item.year,
      poster: ImageMapper.toPoster(item.posterPath),
      rating: item.rating,
      isImported: true,
      matchedAlternativeTitle: SearchMapper.matchedAlternativeTitle(item),
    };
  }

  private static toTmdbItemDto(item: TmdbSearchResultItem): SearchItemDto {
    return {
      source: item.source,
      type: item.type,
      tmdbId: item.tmdbId,
      title: item.title,
      originalTitle: item.originalTitle,
      year: item.year,
      poster: ImageMapper.toPoster(item.posterPath),
      rating: item.rating,
      isImported: item.isImported,
      matchedAlternativeTitle:
        SearchMapper.matchedAlternativeTitle(item) ?? SearchMapper.latinAlternativeTitle(item),
    };
  }

  private static matchedAlternativeTitle(item: SearchResultItem): string | null {
    const { nameKind, matchedName } = item.match;
    if (nameKind !== TitleNameKind.ALTERNATIVE || !matchedName) return null;
    const shown = [item.title, item.originalTitle].map((name) => name?.toLowerCase().trim());
    return shown.includes(matchedName.toLowerCase().trim()) ? null : matchedName;
  }

  private static latinAlternativeTitle(item: TmdbSearchResultItem): string | null {
    const shownTitle = item.title.toLowerCase().trim();
    const candidates = (item.alternativeTitles ?? []).filter(
      (alt) => alt.toLowerCase().trim() !== shownTitle,
    );
    if (candidates.length === 0) return null;
    return candidates.find((alt) => LATIN_SCRIPT.test(alt)) ?? candidates[0];
  }
}
