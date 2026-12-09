export interface IPersonJobQueuePort {
  enqueueScheduledSyncs(tmdbIds: readonly number[]): Promise<void>;
  enqueueStubBackfill(): Promise<void>;
}

export const PERSON_JOB_QUEUE_PORT = Symbol('PERSON_JOB_QUEUE_PORT');
