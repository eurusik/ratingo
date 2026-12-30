import type { FixField, Revision, RevisionDetails } from '@/shared/api';

export const UNKNOWN_FIELD = { field: 'media.fromTheFuture' as FixField };

export function revision(changes: Partial<Revision> = {}): Revision {
  return {
    id: 'change-1',
    origin: 'direct',
    title: { id: 'show', type: 'show', slug: 'quiet-shore', title: 'Тихий берег', poster: null },
    seasonNumber: 1,
    episodeNumber: 2,
    field: 'episode.title',
    textBefore: 'Pilot',
    pictureBefore: null,
    isBeforeOurs: false,
    textAfter: 'Пілот',
    pictureAfter: null,
    isAfterOurs: true,
    actor: { id: 'oksana', username: 'oksana', avatarUrl: null, isProfilePublic: true },
    reason: null,
    isReverted: false,
    createdAt: '2026-12-28T11:57:00.000Z',
    ...changes,
  };
}

export function revisionDetails(changes: Partial<RevisionDetails> = {}): RevisionDetails {
  return {
    ...revision(),
    headSeq: 1,
    laterChanges: [],
    canRevert: true,
    needsReason: false,
    allowedReasons: ['official_translation', 'other'],
    restoredPicture: null,
    ...changes,
  };
}
