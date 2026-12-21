import { type MediaType } from '@/common/enums/media-type.enum';
import { type TitleMatch } from '@/modules/shared/title-search/domain';

/**
 * Search result item from local database.
 */
export interface LocalSearchResult {
  id: string;
  tmdbId: number;
  type: MediaType;
  title: string;
  originalTitle: string | null;
  englishTitle: string | null;
  alternativeTitles: string[] | null;
  slug: string;
  posterPath: string | null;
  rating: number | null;
  releaseDate: Date | null;
  ingestionStatus: string;
  voteCount: number;
  popularity: number;
  match: TitleMatch;
}
