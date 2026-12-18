import { type ImportState } from '@/modules/user-media/domain/constants/import.constants';
import { type ImportLeftovers } from '@/modules/user-media/domain/entities/import-leftovers';
import {
  type ImportMediaType,
  type ImportReviewSummary,
  type ImportReviewMissingTitle,
  type ImportReviewShow,
} from '@/modules/user-media/domain/entities/import-review';

export interface MissingTitleRow extends Record<string, unknown> {
  item_id: string;
  source: string;
  title: string | null;
  search_title: string | null;
  year: number | null;
  media_type: string | null;
  rating: number | null;
  state: string;
  episode_count: number;
  created_at: Date | string;
}

export interface ShowWithoutProgressRow extends Record<string, unknown> {
  item_id: string;
  media_item_id: string;
  title: string;
  slug: string;
  poster_path: string | null;
  release_date: Date | string | null;
  rating: number | null;
}

const MEDIA_TYPES: readonly ImportMediaType[] = ['movie', 'show'];

const toDate = (value: Date | string): Date => (value instanceof Date ? value : new Date(value));

function mediaTypeOf(value: string | null): ImportMediaType | null {
  return MEDIA_TYPES.find((type) => type === value) ?? null;
}

export function toMissingTitle(row: MissingTitleRow): ImportReviewMissingTitle {
  return {
    itemId: row.item_id,
    source: row.source,
    title: row.title,
    searchTitle: row.search_title,
    year: row.year,
    type: mediaTypeOf(row.media_type),
    rating: row.rating,
    state: row.state as ImportState,
    episodeCount: Number(row.episode_count),
    importedAt: toDate(row.created_at),
  };
}

export function toShowWithoutProgress(row: ShowWithoutProgressRow): ImportReviewShow {
  return {
    itemId: row.item_id,
    mediaItemId: row.media_item_id,
    title: row.title,
    slug: row.slug,
    posterPath: row.poster_path,
    releaseDate: row.release_date === null ? null : toDate(row.release_date),
    rating: row.rating,
  };
}

export interface ImportLeftoversRow extends Record<string, unknown> {
  source: string | null;
  missing_titles: number;
  shows_without_progress: number;
}

export function toImportLeftovers(row: ImportLeftoversRow): ImportLeftovers | null {
  const missingTitles = Number(row.missing_titles);
  const showsWithoutProgress = Number(row.shows_without_progress);
  if (missingTitles === 0 && showsWithoutProgress === 0) return null;
  return { source: row.source, missingTitles, showsWithoutProgress };
}

export interface ImportReviewSummaryRow extends Record<string, unknown> {
  missing_titles: number;
  shows_without_progress: number;
  hint_dismissed: boolean;
}

export function toImportReviewSummary(
  row: ImportReviewSummaryRow | undefined,
): ImportReviewSummary {
  return {
    missingTitles: Number(row?.missing_titles ?? 0),
    showsWithoutProgress: Number(row?.shows_without_progress ?? 0),
    hintDismissed: row?.hint_dismissed === true,
  };
}
