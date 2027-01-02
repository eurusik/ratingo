import { type MediaType } from '@/common/enums/media-type.enum';
import { formatUtcDayId, formatUtcHourId } from '@/common/utils/date.util';

export type SyncMediaJobScope = 'daily' | 'window' | 'oneshot';

/**
 * Builds a deterministic job ID for SYNC_MOVIE/SYNC_SHOW BullMQ jobs.
 * - 'daily': deduplicates per UTC day
 * - 'window': deduplicates per dispatch window (trending pipeline use case). Retained
 *   completed jobs from a previous cycle must not suppress the next cycle, otherwise
 *   trendingUpdatedAt is not bumped and trending ranks are cleared as stale.
 *   Pass the dispatcher's window; defaults to the current UTC hour bucket (YYYYMMDDHH).
 * - 'oneshot': deduplicates until the job completes (resolve-import use case)
 */
export function buildSyncMediaJobId(
  type: 'movie' | 'show',
  tmdbId: number,
  scope: SyncMediaJobScope,
  window?: string,
): string {
  const base = `${type}_${tmdbId}`;
  if (scope === 'daily') {
    return `${base}_${formatUtcDayId()}`;
  }
  if (scope === 'window') {
    return `${base}_${window ?? formatUtcHourId()}`;
  }
  return `${base}_oneshot`;
}

/**
 * Builds a job ID for new-releases SYNC_MOVIE jobs. Uses a distinct 'nr' prefix so it
 * never collides with trending sync job IDs (which also embed the movie id).
 */
export function buildNewReleaseJobId(tmdbId: number): string {
  return `nr_movie_${tmdbId}_${formatUtcDayId()}`;
}

export function buildUpcomingMovieJobId(tmdbId: number): string {
  return `up_movie_${tmdbId}_${formatUtcDayId()}`;
}

export function buildUpcomingRefreshJobId(tmdbId: number): string {
  return `upr_movie_${tmdbId}_${formatUtcDayId()}`;
}

export function buildAnticipatedShowJobId(tmdbId: number): string {
  return `ant_show_${tmdbId}_${formatUtcDayId()}`;
}

export function buildAnticipatedRefreshJobId(tmdbId: number): string {
  return `antr_show_${tmdbId}_${formatUtcDayId()}`;
}

export function buildMdblistRatingsJobId(mediaItemId: string, day: string): string {
  return `backfill-mdblist-ratings_${mediaItemId}_${day}`;
}

export function buildAltTitlesBackfillJobId(mediaItemId: string, day: string): string {
  return `backfill-alt_${mediaItemId}_${day}`;
}

export function buildEpisodeDetailsBackfillJobId(showId: string, day: string): string {
  return `backfill-episode-details_${showId}_${day}`;
}

export function buildEpisodeAlignmentJobId(showId: string, day: string): string {
  return `align-show-episodes_${showId}_${day}`;
}

export function buildEpisodeOriginalTitlesBackfillJobId(showId: string, day: string): string {
  return `backfill-episode-original-titles_${showId}_${day}`;
}

export function buildTitleCreditsRefreshJobId(mediaItemId: string, day: string): string {
  return `refresh-title-credits_${mediaItemId}_${day}`;
}

export function buildTitleStillsBackfillJobId(
  type: MediaType,
  tmdbId: number,
  day: string,
): string {
  return `backfill-title-stills_${type}_${tmdbId}_${day}`;
}

export function buildEpisodeTextsRefreshJobId(showId: string, window: string): string {
  return `refresh-episode-texts_${showId}_${window}`;
}

export function buildEnglishTitleBackfillJobId(
  type: MediaType,
  tmdbId: number,
  day: string,
): string {
  return `backfill-english-title_${type}_${tmdbId}_${day}`;
}
