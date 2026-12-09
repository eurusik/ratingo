export const PERSON_SYNC_REASON = {
  FOLLOWED: 'followed',
  VIEWED: 'viewed',
  SCHEDULED: 'scheduled',
} as const;

export type PersonSyncReason = (typeof PERSON_SYNC_REASON)[keyof typeof PERSON_SYNC_REASON];

export interface SyncPersonJobData {
  tmdbId: number;
  reason: PersonSyncReason;
}

export interface IPersonSyncQueuePort {
  enqueueSync(tmdbId: number, reason: PersonSyncReason): Promise<void>;
}

export const PERSON_SYNC_QUEUE_PORT = Symbol('PERSON_SYNC_QUEUE_PORT');
