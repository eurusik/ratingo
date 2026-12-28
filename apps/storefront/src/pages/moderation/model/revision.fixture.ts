import type { Revision, RevisionDetails } from '@/shared/api';

export const DECEMBER_28 = Date.parse('2026-12-28T12:00:00.000Z');

export function revision(changes: Partial<Revision> = {}): Revision {
  return {
    id: 'change-1',
    origin: 'direct',
    title: { id: 'show', type: 'show', slug: 'quiet-shore', title: 'Тихий берег', poster: null },
    seasonNumber: 1,
    episodeNumber: 2,
    field: 'episode.title',
    textBefore: 'Pilot',
    isBeforeOurs: false,
    textAfter: 'Пілот',
    isAfterOurs: true,
    actor: { id: 'oksana', username: 'oksana', avatarUrl: null },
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
    ...changes,
  };
}
