import { type MediaType } from '@/common/enums/media-type.enum';

export interface SupplementalRatings {
  imdbRating: number | null;
  imdbVotes: number | null;
  rottenTomatoesCritics: number | null;
  rottenTomatoesAudience: number | null;
}

export const noSupplementalRatings = (): SupplementalRatings => ({
  imdbRating: null,
  imdbVotes: null,
  rottenTomatoesCritics: null,
  rottenTomatoesAudience: null,
});

export const hasSupplementalRatings = (ratings: SupplementalRatings): boolean =>
  ratings.imdbRating != null ||
  ratings.rottenTomatoesCritics != null ||
  ratings.rottenTomatoesAudience != null;

export interface SupplementalRatingsPort {
  isConfigured(): boolean;
  getSupplementalRatings(tmdbId: number, type: MediaType): Promise<SupplementalRatings>;
}

export const SUPPLEMENTAL_RATINGS_PORT = Symbol('SUPPLEMENTAL_RATINGS_PORT');
