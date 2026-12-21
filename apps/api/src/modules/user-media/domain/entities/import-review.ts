import { type ImportState } from '../constants/import.constants';

import { type CatalogMediaRef } from './ready-media';

export type ImportMediaType = CatalogMediaRef['type'];

export interface ImportReviewMissingTitle {
  itemId: string;
  source: string;
  title: string | null;
  searchTitle: string | null;
  year: number | null;
  type: ImportMediaType | null;
  rating: number | null;
  state: ImportState;
  episodeCount: number;
  importedAt: Date;
}

export interface ImportReviewShow {
  itemId: string;
  mediaItemId: string;
  title: string;
  slug: string;
  posterPath: string | null;
  releaseDate: Date | null;
  rating: number | null;
}

export interface ImportReview {
  missingTitles: ImportReviewMissingTitle[];
  showsWithoutProgress: ImportReviewShow[];
}

export interface ImportReviewSummary {
  missingTitles: number;
  showsWithoutProgress: number;
  hintDismissed: boolean;
}

export interface ImportTitleCandidate {
  tmdbId: number;
  type: ImportMediaType;
  title: string;
  originalTitle: string | null;
  year: number | null;
  posterPath: string | null;
}
