/**
 * Where the author was in the title when they wrote a review or reply.
 * Stored as a snapshot so the badge and spoiler level never change afterwards.
 */
export interface AuthorProgressSnapshot {
  season: number | null;
  episode: number | null;
  finished: boolean;
}

/**
 * Spoiler level of a review or reply, derived from the author's snapshot:
 * - `episode`: blurred until the viewer reaches that episode
 * - `finished`: blurred until the viewer finishes the title
 * - `unknown`: the author's progress is unknown, blurred for everyone
 */
export type SpoilerLevel =
  { kind: 'episode'; season: number; episode: number } | { kind: 'finished' } | { kind: 'unknown' };

export const UNKNOWN_AUTHOR_PROGRESS: AuthorProgressSnapshot = {
  season: null,
  episode: null,
  finished: false,
};

export function hasKnownProgress(snapshot: AuthorProgressSnapshot): boolean {
  return snapshot.finished || (snapshot.season !== null && snapshot.episode !== null);
}

export function toSpoilerLevel(
  hasSpoiler: boolean,
  snapshot: AuthorProgressSnapshot,
): SpoilerLevel | null {
  if (!hasSpoiler) return null;
  if (snapshot.finished) return { kind: 'finished' };
  if (snapshot.season !== null && snapshot.episode !== null) {
    return { kind: 'episode', season: snapshot.season, episode: snapshot.episode };
  }
  return { kind: 'unknown' };
}

/**
 * The snapshot as other people may see it: hidden when the author keeps their
 * profile private or hides their watch history.
 */
export function visibleAuthorProgress(
  snapshot: AuthorProgressSnapshot,
  author: { isProfilePublic: boolean; showWatchHistory: boolean },
): AuthorProgressSnapshot | null {
  if (!author.isProfilePublic || !author.showWatchHistory) return null;
  return hasKnownProgress(snapshot) ? snapshot : null;
}
