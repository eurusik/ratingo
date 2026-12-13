export interface AuthorProgressSnapshot {
  season: number | null;
  episode: number | null;
  finished: boolean;
}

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

export function visibleAuthorProgress(
  snapshot: AuthorProgressSnapshot,
  author: { isProfilePublic: boolean; showWatchHistory: boolean },
): AuthorProgressSnapshot | null {
  if (!author.isProfilePublic || !author.showWatchHistory) return null;
  return hasKnownProgress(snapshot) ? snapshot : null;
}
