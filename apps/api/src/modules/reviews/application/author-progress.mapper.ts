import type { MediaProgress } from '@/modules/user-media/public';

import {
  UNKNOWN_AUTHOR_PROGRESS,
  type AuthorProgressSnapshot,
} from '../domain/entities/author-progress.entity';

export function toAuthorProgressSnapshot(progress: MediaProgress | null): AuthorProgressSnapshot {
  if (!progress) return UNKNOWN_AUTHOR_PROGRESS;
  if (progress.kind === 'movie') {
    return { season: null, episode: null, finished: progress.watched };
  }
  return { season: progress.season, episode: progress.episode, finished: progress.finished };
}

export function sameProgress(a: AuthorProgressSnapshot, b: AuthorProgressSnapshot): boolean {
  return a.season === b.season && a.episode === b.episode && a.finished === b.finished;
}
