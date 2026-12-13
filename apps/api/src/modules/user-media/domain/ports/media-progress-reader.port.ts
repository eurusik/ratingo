export const MEDIA_PROGRESS_READER = Symbol('MEDIA_PROGRESS_READER');

/**
 * Where a user is in one title.
 * Shows: the furthest watched regular episode (specials excluded) and whether
 * the user finished it (completed or caught up). Movies: whether it was watched.
 */
export type MediaProgress =
  | { kind: 'show'; season: number | null; episode: number | null; finished: boolean }
  | { kind: 'movie'; watched: boolean };

/**
 * How many titles a user tracks in watch history, split by type.
 */
export interface TrackedTitleCounts {
  shows: number;
  movies: number;
}

/**
 * Read-only view of a user's progress, for other modules.
 */
export interface IMediaProgressReader {
  /**
   * Null when the user has neither a state nor watched episodes for the title.
   */
  getProgress(userId: string, mediaItemId: string): Promise<MediaProgress | null>;

  countTracked(userId: string): Promise<TrackedTitleCounts>;
}
