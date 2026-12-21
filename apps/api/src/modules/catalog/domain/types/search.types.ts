import { type MediaType } from '@/common/enums/media-type.enum';
import { type TitleMatch } from '@/modules/shared/title-search/domain';

/**
 * Source of the search result.
 */
export const SEARCH_SOURCE = {
  LOCAL: 'local',
  TMDB: 'tmdb',
} as const;

type SearchSource = (typeof SEARCH_SOURCE)[keyof typeof SEARCH_SOURCE];

/**
 * Base search result item (common fields).
 */
interface BaseSearchResultItem {
  source: SearchSource;
  type: MediaType;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  year: number | null;
  posterPath: string | null;
  rating: number;
  alternativeTitles: string[] | null;
  match: TitleMatch;
}

/**
 * Local search result item (from our database).
 */
export interface LocalSearchResultItem extends BaseSearchResultItem {
  source: typeof SEARCH_SOURCE.LOCAL;
  id: string;
  slug: string;
  englishTitle: string | null;
  alternativeTitles: string[] | null;
}

/**
 * TMDB search result item (from external API).
 */
export interface TmdbSearchResultItem extends BaseSearchResultItem {
  source: typeof SEARCH_SOURCE.TMDB;
  isImported: boolean;
}

export type SearchResultItem = LocalSearchResultItem | TmdbSearchResultItem;

export interface HybridSearchResult {
  query: string;
  searchedAs: string | null;
  results: SearchResultItem[];
}
