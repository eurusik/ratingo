import type { MediaProgress } from '@/modules/user-media/public';

import {
  UNKNOWN_AUTHOR_PROGRESS,
  type AuthorProgressSnapshot,
} from '../domain/entities/author-progress.entity';

/**
 * Turns a user's live progress into the snapshot stored with a review or reply.
 */
export function toAuthorProgressSnapshot(progress: MediaProgress | null): AuthorProgressSnapshot {
  if (!progress) return UNKNOWN_AUTHOR_PROGRESS;
  if (progress.kind === 'movie') {
    return { season: null, episode: null, finished: progress.watched };
  }
  return { season: progress.season, episode: progress.episode, finished: progress.finished };
}
