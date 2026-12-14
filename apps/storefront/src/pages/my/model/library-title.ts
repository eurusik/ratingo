import type { MediaType, SavedItem, UserMediaState } from '@/shared/api';
import { scoreFromPercent, yearFromDate } from '@/shared/lib';

export interface LibraryTitle {
  mediaItemId: string;
  type: MediaType;
  slug: string;
  title: string;
  imageUrl?: string;
  year?: number;
  releaseDate?: string;
  score?: number;
  alsoKnownAs?: string;
  searchRelevance?: number;
}

type Summary = NonNullable<UserMediaState['mediaSummary']> | SavedItem['mediaSummary'];

export function titleOf(mediaItemId: string, summary: Summary): LibraryTitle {
  return {
    mediaItemId,
    type: summary.type,
    slug: summary.slug,
    title: summary.title,
    imageUrl: summary.poster?.medium,
    year: yearFromDate(summary.releaseDate),
    releaseDate: summary.releaseDate ?? undefined,
    score: scoreFromPercent(summary.qualityScore),
    alsoKnownAs: summary.matchedAlternativeTitle ?? undefined,
    searchRelevance: summary.searchRelevance ?? undefined,
  };
}
